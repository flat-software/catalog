package shutterencoder.utils;

import java.awt.Component;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Portal-aware drop-in wrapper for FlatLaf's SystemFileChooser.
 * Inside Flatpak, invokes /usr/bin/zenity (which uses GtkFileChooserNative ->
 * org.freedesktop.portal.FileChooser) so files and output folders can be picked
 * safely through the host desktop portal without broad filesystem permissions.
 */
public class SystemFileChooser {

    public static final int APPROVE_OPTION = com.formdev.flatlaf.util.SystemFileChooser.APPROVE_OPTION;
    public static final int CANCEL_OPTION = com.formdev.flatlaf.util.SystemFileChooser.CANCEL_OPTION;
    public static final int ERROR_OPTION = -1;

    public static final int FILES_ONLY = com.formdev.flatlaf.util.SystemFileChooser.FILES_ONLY;
    public static final int DIRECTORIES_ONLY = com.formdev.flatlaf.util.SystemFileChooser.DIRECTORIES_ONLY;
    public static final int FILES_AND_DIRECTORIES = 2;

    public static class FileNameExtensionFilter {
        final String description;
        final String[] extensions;

        public FileNameExtensionFilter(String description, String... extensions) {
            this.description = description;
            this.extensions = extensions;
        }
    }

    private boolean multiSelectionEnabled = false;
    private int fileSelectionMode = FILES_ONLY;
    private File currentDirectory = null;
    private File selectedFile = null;
    private File[] selectedFiles = new File[0];
    private final List<FileNameExtensionFilter> filters = new ArrayList<>();

    public void setMultiSelectionEnabled(boolean b) {
        this.multiSelectionEnabled = b;
    }

    public void setFileSelectionMode(int mode) {
        this.fileSelectionMode = mode;
    }

    public void setCurrentDirectory(File dir) {
        this.currentDirectory = dir;
    }

    public File getCurrentDirectory() {
        if (currentDirectory != null) {
            return currentDirectory;
        }
        if (selectedFile != null) {
            return selectedFile.isDirectory() ? selectedFile : selectedFile.getParentFile();
        }
        return new File(System.getProperty("user.home"));
    }

    public void setSelectedFile(File file) {
        this.selectedFile = file;
    }

    public File getSelectedFile() {
        return selectedFile;
    }

    public File[] getSelectedFiles() {
        if (selectedFiles != null && selectedFiles.length > 0) {
            return selectedFiles;
        }
        if (selectedFile != null) {
            return new File[] { selectedFile };
        }
        return new File[0];
    }

    public void addChoosableFileFilter(FileNameExtensionFilter filter) {
        if (filter != null) {
            filters.add(filter);
        }
    }

    public int showOpenDialog(Component parent) {
        if (usePortalZenity()) {
            return runZenity(false);
        }
        return runFallback(parent, false);
    }

    public int showSaveDialog(Component parent) {
        if (usePortalZenity()) {
            return runZenity(true);
        }
        return runFallback(parent, true);
    }

    private static boolean usePortalZenity() {
        return new File("/.flatpak-info").exists() && new File("/usr/bin/zenity").canExecute();
    }

    private int runZenity(boolean save) {
        List<String> cmd = new ArrayList<>();
        cmd.add("/usr/bin/zenity");
        cmd.add("--file-selection");
        cmd.add("--separator=\n");

        if (fileSelectionMode == DIRECTORIES_ONLY) {
            cmd.add("--directory");
        }
        if (multiSelectionEnabled && !save) {
            cmd.add("--multiple");
        }
        if (save) {
            cmd.add("--save");
            cmd.add("--confirm-overwrite");
        }

        String initialPath = resolveInitialPath(save);
        if (initialPath != null && !initialPath.isEmpty()) {
            cmd.add("--filename=" + initialPath);
        }

        if (!filters.isEmpty() && fileSelectionMode != DIRECTORIES_ONLY) {
            for (FileNameExtensionFilter f : filters) {
                StringBuilder sb = new StringBuilder();
                sb.append(f.description != null && !f.description.isEmpty() ? f.description : "Files");
                sb.append(" |");
                if (f.extensions != null) {
                    for (String ext : f.extensions) {
                        if (ext != null && !ext.isEmpty()) {
                            String clean = ext.startsWith(".") ? ext.substring(1) : ext;
                            sb.append(" *.").append(clean);
                            sb.append(" *.").append(clean.toUpperCase());
                        }
                    }
                }
                cmd.add("--file-filter=" + sb);
            }
            cmd.add("--file-filter=All files | *");
        }

        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.redirectErrorStream(false);
            Process proc = pb.start();

            List<String> lines = new ArrayList<>();
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(proc.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    if (!line.isEmpty()) {
                        lines.add(line);
                    }
                }
            }

            int exit = proc.waitFor();
            if (exit == 0 && !lines.isEmpty()) {
                selectedFiles = new File[lines.size()];
                for (int i = 0; i < lines.size(); i++) {
                    selectedFiles[i] = new File(lines.get(i));
                }
                selectedFile = selectedFiles[0];
                currentDirectory = selectedFile.isDirectory() ? selectedFile : selectedFile.getParentFile();
                return APPROVE_OPTION;
            }
            return CANCEL_OPTION;
        } catch (Exception e) {
            return runFallback(null, save);
        }
    }

    private String resolveInitialPath(boolean save) {
        if (selectedFile != null) {
            if (selectedFile.isAbsolute()) {
                return selectedFile.getPath();
            }
            if (currentDirectory != null && currentDirectory.exists()) {
                return new File(currentDirectory, selectedFile.getPath()).getPath();
            }
            return selectedFile.getName();
        }
        if (currentDirectory != null && currentDirectory.exists() && currentDirectory.isDirectory()) {
            String p = currentDirectory.getPath();
            return p.endsWith("/") ? p : (p + "/");
        }
        String defaultOut = System.getenv("SHUTTER_DEFAULT_OUTPUT");
        if (save && defaultOut != null && !defaultOut.isEmpty()) {
            File d = new File(defaultOut);
            if (d.exists() && d.isDirectory()) {
                return d.getPath() + "/";
            }
        }
        return null;
    }

    private int runFallback(Component parent, boolean save) {
        com.formdev.flatlaf.util.SystemFileChooser fc = new com.formdev.flatlaf.util.SystemFileChooser();
        fc.setMultiSelectionEnabled(multiSelectionEnabled);
        fc.setFileSelectionMode(fileSelectionMode);
        if (currentDirectory != null && currentDirectory.exists()) {
            fc.setCurrentDirectory(currentDirectory);
        }
        if (selectedFile != null) {
            fc.setSelectedFile(selectedFile);
        }
        for (FileNameExtensionFilter f : filters) {
            fc.addChoosableFileFilter(
                    new com.formdev.flatlaf.util.SystemFileChooser.FileNameExtensionFilter(
                            f.description, f.extensions));
        }
        int res = save ? fc.showSaveDialog(parent) : fc.showOpenDialog(parent);
        if (res == APPROVE_OPTION) {
            selectedFile = fc.getSelectedFile();
            selectedFiles = fc.getSelectedFiles();
            currentDirectory = fc.getCurrentDirectory();
        }
        return res;
    }
}
