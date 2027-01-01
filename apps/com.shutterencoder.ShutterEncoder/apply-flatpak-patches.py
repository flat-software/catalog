#!/usr/bin/env python3
"""Apply Flatpak hygiene patches to Shutter Encoder Java sources before javac."""

from pathlib import Path
import sys

SRC_ROOT = Path(sys.argv[1])


def replace_once(path: Path, old: str, new: str) -> None:
    raw = path.read_text(encoding="utf-8")
    eol = "\r\n" if "\r\n" in raw else "\n"
    norm = raw.replace("\r\n", "\n")
    if old not in norm:
        raise RuntimeError(f"Expected snippet not found in {path}:\n{old}")
    if norm.count(old) != 1:
        raise RuntimeError(f"Expected snippet matched {norm.count(old)} times in {path}")
    updated = norm.replace(old, new, 1)
    if eol == "\r\n":
        updated = updated.replace("\n", "\r\n")
    path.write_text(updated, encoding="utf-8")


# 1. Main.java: Store config & settings.xml under XDG_CONFIG_HOME/Shutter Encoder on Linux
main_java = SRC_ROOT / "shutterencoder/ui/main/Main.java"
replace_once(
    main_java,
    'public static File documents = new File(System.getProperty("user.home") + "/Shutter Encoder");',
    'public static File documents = resolveDocumentsDir();\n'
    '\tprivate static File resolveDocumentsDir() {\n'
    '\t\tif (System.getProperty("os.name", "").contains("Linux")) {\n'
    '\t\t\tString xdg = System.getenv("XDG_CONFIG_HOME");\n'
    '\t\t\tif (xdg != null && !xdg.isEmpty()) return new File(xdg + "/Shutter Encoder");\n'
    '\t\t\treturn new File(System.getProperty("user.home") + "/.config/Shutter Encoder");\n'
    '\t\t}\n'
    '\t\treturn new File(System.getProperty("user.home") + "/Shutter Encoder");\n'
    '\t}',
)

# 2. Update.java: Disable built-in self-updater (updates flow through Flatpak)
update_java = SRC_ROOT / "shutterencoder/ui/others/Update.java"
replace_once(
    update_java,
    'public static void newVersion() {',
    'public static void newVersion() {\n\t\tif (new File("/.flatpak-info").exists()) return;',
)

# 3. Settings.java: Default btnDisableUpdate to selected inside Flatpak
settings_java = SRC_ROOT / "shutterencoder/ui/others/Settings.java"
replace_once(
    settings_java,
    'btnDisableUpdate.setName("btnDisableUpdate");',
    'btnDisableUpdate.setName("btnDisableUpdate");\n'
    '\t\tif (new File("/.flatpak-info").exists()) { btnDisableUpdate.setSelected(true); btnDisableUpdate.setEnabled(false); }',
)

# 4. Ytdlp.java: Use bundled Library/yt-dlp on Linux and disable runtime self-update in Flatpak
ytdlp_java = SRC_ROOT / "shutterencoder/library/Ytdlp.java"
replace_once(
    ytdlp_java,
    'public static boolean checkYOUTUBEDL() {',
    'public static boolean checkYOUTUBEDL() {\n'
    '\t\tif (!shutterencoder.ui.others.Settings.btnCustomYtdlpPath.isSelected() && System.getProperty("os.name", "").contains("Linux")) {\n'
    '\t\t\tFile bundled = new File(shutterencoder.utils.Utils.getLibraryPath() + "/yt-dlp");\n'
    '\t\t\tif (bundled.exists()) {\n'
    '\t\t\t\tytdlp = bundled;\n'
    '\t\t\t\tPathToYOUTUBEDL = \'"\' + ytdlp.toString() + \'"\';\n'
    '\t\t\t\treturn true;\n'
    '\t\t\t}\n'
    '\t\t}',
)
replace_once(
    ytdlp_java,
    'public static void update() {',
    'public static void update() {\n\t\tif (new File("/.flatpak-info").exists()) return;',
)

# 5. FunctionUtils.java: When "Same as source" points to a read-only document-portal
#    single-file mount (/run/user/*/doc/*), fall back cleanly to SHUTTER_DEFAULT_OUTPUT.
func_utils = SRC_ROOT / "shutterencoder/functions/utils/FunctionUtils.java"
replace_once(
    func_utils,
    '\t\telse\n'
    '\t\t{\n'
    '\t\t\toutput = file.getParent();\n'
    '\t\t\t\n'
    '\t\t\tlblDestination1.setText(output);',
    '\t\telse\n'
    '\t\t{\n'
    '\t\t\toutput = file.getParent();\n'
    '\t\t\tif (output == null || !new File(output).canWrite()) {\n'
    '\t\t\t\tString fallbackOut = System.getenv("SHUTTER_DEFAULT_OUTPUT");\n'
    '\t\t\t\tif (fallbackOut != null && !fallbackOut.isEmpty()) {\n'
    '\t\t\t\t\tFile outDir = new File(fallbackOut);\n'
    '\t\t\t\t\tif (!outDir.exists()) outDir.mkdirs();\n'
    '\t\t\t\t\toutput = outDir.getAbsolutePath();\n'
    '\t\t\t\t}\n'
    '\t\t\t}\n'
    '\t\t\t\n'
    '\t\t\tlblDestination1.setText(output);',
)

# 6. VideoPlayerCore.java: Guard against null SourceDataLine when audio output is unavailable
video_player_core = SRC_ROOT / "shutterencoder/ui/videoplayer/VideoPlayerCore.java"
replace_once(
    video_player_core,
    '\t\t\t\t\t\t\ttry {\n'
    '\t\t\t\t\t\t\t\taudioInputStream.close();\n'
    '\t\t\t\t\t\t\t} catch (IOException e) {}\n'
    '\t\t\t\t\t\t\tline.flush();',
    '\t\t\t\t\t\t\ttry {\n'
    '\t\t\t\t\t\t\t\taudioInputStream.close();\n'
    '\t\t\t\t\t\t\t} catch (IOException e) {}\n'
    '\t\t\t\t\t\t\tif (line != null) line.flush();',
)

# 7. Route SystemFileChooser imports through our portal-aware shutterencoder.utils.SystemFileChooser
swapped = 0
for java_file in SRC_ROOT.rglob("*.java"):
    if java_file.name == "SystemFileChooser.java":
        continue
    text = java_file.read_text(encoding="utf-8")
    if "import com.formdev.flatlaf.util.SystemFileChooser;" in text:
        java_file.write_text(
            text.replace(
                "import com.formdev.flatlaf.util.SystemFileChooser;",
                "import shutterencoder.utils.SystemFileChooser;",
            ),
            encoding="utf-8",
        )
        swapped += 1

if swapped < 8:
    raise RuntimeError(f"Expected >= 8 SystemFileChooser imports replaced, got {swapped}")

print(f"Flatpak patches applied cleanly ({swapped} SystemFileChooser imports routed to portal wrapper).")
