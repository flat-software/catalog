import {createContext, type FC, type ReactNode, useContext, useEffect, useState} from "react";
import type {AppProvenance, TierBadgeId} from "../data/types";

export const SUPPORTED_LOCALES = ["en", "fr", "de", "es", "ja", "zh-Hans"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  ja: "日本語",
  "zh-Hans": "中文",
};

export const LOCALE_SHORT: Record<Locale, string> = {
  en: "EN",
  fr: "FR",
  de: "DE",
  es: "ES",
  ja: "JA",
  "zh-Hans": "中文",
};

interface Messages {
  nav: {
    catalog: string;
    publishers: string;
    tiers: string;
    setup: string;
    addRepo: string;
    themeLabel: string;
    languageLabel: string;
  };
  footer: {
    tagline: string;
  };
  home: {
    eyebrow: string;
    titleLead: string;
    titleAccent: string;
    subtitle: string;
    addRepoCta: string;
    howTiersWork: string;
    terminalSetup: string;
    verifiedApps: string;
    searchPlaceholder: string;
    all: string;
    allCategories: string;
    supportsLocaleFilter: (langName: string) => string;
    sortLabel: string;
    sortFeatured: string;
    sortRecentlyUpdated: string;
    sortMostInstalled: string;
    sortMostStarred: string;
    sortAZ: string;
    recentlyUpdatedTitle: string;
    recentlyUpdatedSubtitle: string;
    recentlyUpdatedAction: string;
    showing: (shown: number, total: number) => string;
    resetFilters: string;
    emptyTitle: string;
    emptySubtitle: string;
  };
  tiers: Record<TierBadgeId, {label: string; summary: string}>;
  categories: Record<string, string>;
  disclosures: Record<string, string>;
  disclosureDetails: Record<string, {title: string; reason: string}>;
  copy: {
    copy: string;
    copied: string;
  };
  search: {
    trigger: string;
    triggerLabel: string;
    placeholder: string;
    appsHeading: string;
    featuredAppsHeading: string;
    publishersHeading: string;
    emptyTitle: string;
    emptySubtitle: string;
    navigateHint: string;
    openHint: string;
    closeHint: string;
    clearSearch: string;
    resultsCount: (count: number) => string;
  };
  badge: {
    embedButton: string;
    dialogTitle: string;
    dialogSubtitle: (name: string) => string;
    previewLabel: string;
    lightSurface: string;
    darkSurface: string;
    markdownLabel: string;
    htmlLabel: string;
  };
  app: {
    backToCatalog: string;
    by: string;
    installApp: string;
    installViaTerminal: string;
    moreInstallOptions: string;
    copyInstallCommand: string;
    copyRunCommand: string;
    copyAppId: string;
    terminalInstructions: string;
    copiedInstallCommand: string;
    copiedRunCommand: string;
    copiedAppId: string;
    userInstallToggleLabel: string;
    userInstallToggleHint: string;
    firstTimeRemoteDrawer: string;
    terminalDialogTitle: (name: string) => string;
    terminalDialogSubtitle: string;
    terminalDialogRemoteNote: string;
    whyFlatportTitle: string;
    developerApproved: string;
    developerApprovedTrust: string;
    viewApprovalProof: string;
    installLabel: string;
    addRepoBtn: string;
    setupGuideBtn: string;
    about: (name: string) => string;
    releaseNotes: string;
    showOlderReleases: (n: number) => string;
    hideOlderReleases: string;
    trustTitle: string;
    hardwareTested: string;
    nativeWayland: string;
    x11Compat: string;
    strictSandbox: string;
    disclosedSandbox: string;
    worksOffline: string;
    worksOfflineTrust: string;
    provenanceTrust: Record<AppProvenance, string>;
    reviewedPermissions: string;
    learnTiers: string;
    packageDetails: string;
    appId: string;
    packaging: string;
    packagingVendor: string;
    packagingHosted: string;
    provenance: string;
    provenanceLabel: Record<AppProvenance, string>;
    autoUpdaters: string;
    autoUpdatersValue: string;
    architectures: string;
    runtime: string;
    languages: string;
    languageCount: (count: number) => string;
    englishOnly: string;
    viewLanguages: string;
    supportsCurrentLanguage: (langName: string) => string;
    languagesModalTitle: (name: string) => string;
    languagesModalSubtitle: (count: number) => string;
    license: string;
    proprietary: string;
    viewLicense: string;
    licenseModalTitle: (name: string) => string;
    proprietaryNotice: string;
    openVendorTerms: string;
    spdxReference: string;
    close: string;
    projectWebsite: string;
    reportIssue: string;
    viewManifest: string;
    reportPackagingIssue: string;
    buildProvenanceCi: string;
    installs30dChip: (formatted: string) => string;
    installsLast30Days: (count: number) => string;
    retina: string;
    zoom: string;
    moreBy: (name: string) => string;
    viewAllBy: string;
    similarApps: string;
    browseCatalog: string;
  };
  publishersPage: {
    title: string;
    lead: string;
    appCount: (count: number) => string;
    backToPublishers: string;
    appsBy: (name: string) => string;
    website: string;
    installAllButton: (count: number) => string;
    installAllDialogTitle: (count: number, name: string) => string;
    installAllDialogSubtitle: (count: number, name: string) => string;
    installAllCommandLabel: (count: number) => string;
  };
  tiersPage: {
    title: string;
    lead: string;
    currentlyCount: (count: number, tier: string) => string;
    goldIntro: string;
    goldBody: string;
    goldBullets: [string, string, string];
    silverIntro: string;
    silverBody: string;
    silverBullets: [string, string, string];
    compatIntro: string;
    compatBody: string;
    compatBullets: [string, string];
    baselineEyebrow: string;
    baselineHeading: string;
    baselineSubtitle: string;
    baselineItems: [
      {title: string; desc: string},
      {title: string; desc: string},
      {title: string; desc: string},
      {title: string; desc: string},
    ];
    browseAll: (count: number) => string;
  };
  setupPage: {
    title: string;
    lead: (count: number) => string;
    step1Title: string;
    step1BodyPrefix: string;
    step1BodySuffix: string;
    step1CmdLabel: string;
    downloadManifest: string;
    step2Title: string;
    step2Body: string;
    step2ExampleLabel: string;
    step2UpdateLabel: string;
    endpointsTitle: string;
    endpointsBodyPrefix: string;
    endpointsBodySuffix: string;
    ostreeRemote: string;
    repoManifest: string;
    catalogJson: string;
    signingKey1: string;
    signingKey2: string;
    r2Footer: string;
  };
}

const MESSAGES: Record<Locale, Messages> = {
  en: {
    nav: {
      catalog: "Catalog",
      publishers: "Publishers",
      tiers: "Validation Tiers",
      setup: "Install Flatport",
      addRepo: "Add Repository",
      themeLabel: "Toggle dark mode",
      languageLabel: "Language",
    },
    footer: {
      tagline: "Curated, patched, and hardware-verified Flatpak catalog · Dual-key GPG signed",
    },
    home: {
      eyebrow: "OSTree Flatpak Repository · Dual-Key GPG Signed",
      titleLead: "Curated Linux desktop apps,",
      titleAccent: "hardware-verified.",
      subtitle:
        "Real Flatpak packages with tight sandboxes, native Wayland testing, ARM64 builds, and transparent Gold, Silver, and Compatible trust tiers.",
      addRepoCta: "Add Flatport Repository",
      howTiersWork: "How tiers work",
      terminalSetup: "Terminal setup",
      verifiedApps: "verified apps",
      searchPlaceholder: "Search apps, developers, or App IDs...",
      all: "All",
      allCategories: "All Categories",
      supportsLocaleFilter: (langName) => `Supports ${langName}`,
      sortLabel: "Sort apps",
      sortFeatured: "Featured",
      sortRecentlyUpdated: "Recently updated",
      sortMostInstalled: "Most installed",
      sortMostStarred: "Most Starred",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Recently Updated",
      recentlyUpdatedSubtitle: "Latest verified releases across Flatport",
      recentlyUpdatedAction: "Sort by recent",
      showing: (shown, total) => `Showing ${shown} of ${total} apps`,
      resetFilters: "Reset filters",
      emptyTitle: "No apps match those filters.",
      emptySubtitle: "Try clearing your search or switching tiers.",
    },
    tiers: {
      gold: {
        label: "Gold",
        summary: "Works seamlessly out of the box with our tightest privacy sandbox.",
      },
      silver: {
        label: "Silver",
        summary: "Works great natively, with specific reviewed system permissions.",
      },
      compatible: {
        label: "Compatible",
        summary: "Tested and works reliably using compatibility mode.",
      },
      pending: {
        label: "Pending",
        summary: "Newly packaged; awaiting hands-on verification.",
      },
    },
    categories: {
      "Media & Audio": "Media & Audio",
      "Design & Photo": "Design & Photo",
      "Developer Tools": "Developer Tools",
      Productivity: "Productivity",
      "Internet & Mail": "Internet & Mail",
      Communication: "Communication",
      Utilities: "Utilities",
      "Reading & Notes": "Reading & Notes",
      "Desktop Apps": "Desktop Apps",
    },
    disclosures: {
      "secret-service-keyring": "Saves login credentials in your system keychain",
      "documents-folder-access": "Can access your Documents folder",
      "pictures-folder-access": "Can access your Pictures folder",
      "videos-folder-access": "Can access your Videos folder",
      "music-folder-access": "Can access your Music folder",
      "media-folders-access": "Can access your media folders (Documents, Pictures, Videos, Music)",
      "direct-camera-v4l2": "Direct webcam access (until upstream supports the Camera portal)",
      "usb-license-dongle": "USB device access for hardware license dongles",
      "xwayland-required": "Runs via compatibility mode (upstream does not yet support native Wayland)",
      "proprietary-extra-data": "Downloads the official vendor binary at install time and verifies its checksum",
      "gpu-hardware-access": "Direct GPU hardware access for graphics acceleration or compute",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "System Keychain",
        reason: "Saves sign-in sessions and API tokens encrypted in your desktop keychain instead of plain text.",
      },
      "documents-folder-access": {
        title: "Documents Folder",
        reason: "Lets you open, save, and organize projects directly inside your Documents folder.",
      },
      "pictures-folder-access": {
        title: "Pictures Folder",
        reason: "Lets you browse, import, and export images directly from your Pictures folder.",
      },
      "videos-folder-access": {
        title: "Videos Folder",
        reason: "Lets you open and export video files directly in your Videos folder.",
      },
      "music-folder-access": {
        title: "Music Folder",
        reason: "Lets the app scan and play your local audio library inside your Music folder.",
      },
      "media-folders-access": {
        title: "Media Folders",
        reason: "Lets you import and save assets across your Documents, Pictures, Videos, and Music folders.",
      },
      "direct-camera-v4l2": {
        title: "Webcam Access",
        reason: "Needed for video calls and camera capture until the app adopts the standard desktop camera portal.",
      },
      "usb-license-dongle": {
        title: "USB License Dongle",
        reason: "Detects your physical hardware license key connected over USB to unlock pro features.",
      },
      "xwayland-required": {
        title: "Compatibility Display Mode",
        reason: "Displays windows via X11 compatibility mode because the app does not yet support native Wayland.",
      },
      "proprietary-extra-data": {
        title: "Verified Vendor Download",
        reason: "Fetches the official vendor package during installation and verifies its SHA-256 checksum to respect its license.",
      },
      "gpu-hardware-access": {
        title: "GPU Hardware Access",
        reason: "Uses your graphics card directly for hardware-accelerated rendering, encoding, or local compute.",
      },
    },
    copy: {copy: "Copy", copied: "Copied"},
    search: {
      trigger: "Search…",
      triggerLabel: "Search apps and publishers",
      placeholder: "Search apps, publishers, categories, or App IDs…",
      appsHeading: "Apps",
      featuredAppsHeading: "Featured Apps",
      publishersHeading: "Publishers",
      emptyTitle: "No matching apps or publishers",
      emptySubtitle: "Try another name, category, or App ID.",
      navigateHint: "Navigate",
      openHint: "Open",
      closeHint: "Close",
      clearSearch: "Clear search",
      resultsCount: (count) => (count === 1 ? "1 result" : `${count} results`),
    },
    badge: {
      embedButton: "Embed badge",
      dialogTitle: "Get it on Flatport Badge",
      dialogSubtitle: (name) =>
        `Add an official Flatport badge to ${name}'s README or website.`,
      previewLabel: "Preview",
      lightSurface: "Light background",
      darkSurface: "Dark background",
      markdownLabel: "Markdown (GitHub README)",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "Back to Catalog",
      by: "by",
      installApp: "Install",
      installViaTerminal: "Install via Terminal",
      moreInstallOptions: "More install options",
      copyInstallCommand: "Copy install command",
      copyRunCommand: "Copy run command",
      copyAppId: "Copy App ID",
      terminalInstructions: "Terminal install instructions…",
      copiedInstallCommand: "Install command copied",
      copiedRunCommand: "Run command copied",
      copiedAppId: "App ID copied",
      userInstallToggleLabel: "Current user only (--user)",
      userInstallToggleHint: "Install for your account without administrator privileges.",
      firstTimeRemoteDrawer: "First time? Add Flatport remote",
      terminalDialogTitle: (name) => `Install ${name} via Terminal`,
      terminalDialogSubtitle:
        "Run this command in your terminal to install directly from the Flatport repository.",
      terminalDialogRemoteNote: "Haven't added the Flatport repository yet?",
      whyFlatportTitle: "Why Flatport's build",
      developerApproved: "Developer Approved",
      developerApprovedTrust: "Approved by the upstream developer",
      viewApprovalProof: "View verification",
      installLabel: "Install with Flatpak (after adding the Flatport remote)",
      addRepoBtn: "Add Flatport Repo",
      setupGuideBtn: "Setup Guide",
      about: (name) => `About ${name}`,
      releaseNotes: "Release Notes",
      showOlderReleases: (n) => (n === 1 ? "Show 1 older release" : `Show ${n} older releases`),
      hideOlderReleases: "Hide older releases",
      trustTitle: "Trust & Verification",
      hardwareTested: "Hardware-tested by Flatport",
      nativeWayland: "Native desktop display support (Wayland)",
      x11Compat: "Runs via X11 compatibility mode",
      strictSandbox: "Tightest privacy sandbox (no extra host permissions)",
      disclosedSandbox: "Reviewed sandbox with specific permissions below",
      worksOffline: "Works offline",
      worksOfflineTrust: "Works offline — no internet access granted in sandbox",
      provenanceTrust: {
        source: "Built from public source code in transparent CI",
        repackaged: "Official upstream release repackaged & signed by Flatport",
        "extra-data": "Downloads official vendor binary at install time with SHA-256 verification",
      },
      reviewedPermissions: "Reviewed Permissions & Notes",
      learnTiers: "Learn how Gold, Silver & Compatible tiers work →",
      packageDetails: "Package Details",
      appId: "App ID",
      packaging: "Packaging",
      packagingVendor: "Verified Vendor Download",
      packagingHosted: "Flatport Hosted",
      provenance: "Provenance",
      provenanceLabel: {
        source: "Built from source",
        repackaged: "Repackaged upstream",
        "extra-data": "Vendor binary (SHA-256)",
      },
      autoUpdaters: "Auto-updaters",
      autoUpdatersValue: "Disabled · updates via Flatpak",
      architectures: "Architectures",
      runtime: "Runtime",
      languages: "Languages",
      languageCount: (count) => (count === 1 ? "1 language" : `${count} languages`),
      englishOnly: "English only",
      viewLanguages: "View supported languages",
      supportsCurrentLanguage: (langName) => `Supports ${langName}`,
      languagesModalTitle: (name) => `${name} Languages`,
      languagesModalSubtitle: (count) =>
        `Verified UI translations included in this package (${count}).`,
      license: "License",
      proprietary: "Proprietary",
      viewLicense: "View license",
      licenseModalTitle: (name) => `${name} License`,
      proprietaryNotice:
        "This application is proprietary software distributed under the vendor's official terms and license agreement. Source code is not publicly licensed for modification or redistribution.",
      openVendorTerms: "Read official vendor license & terms",
      spdxReference: "View full SPDX license text",
      close: "Close",
      projectWebsite: "Project Website",
      reportIssue: "Report an Issue",
      viewManifest: "View Manifest on GitHub",
      reportPackagingIssue: "Report packaging issue",
      buildProvenanceCi: "Build provenance & CI runs",
      installs30dChip: (formatted) => `${formatted} installs / 30d`,
      installsLast30Days: (count) => `${count.toLocaleString()} installs in the last 30 days`,
      retina: "Retina",
      zoom: "Zoom",
      moreBy: (name) => `More by ${name}`,
      viewAllBy: "View publisher page →",
      similarApps: "Similar apps",
      browseCatalog: "Browse full catalog →",
    },
    publishersPage: {
      title: "Publishers",
      lead: "Browse the independent developers, open-source teams, and companies behind the apps in Flatport.",
      appCount: (count) => (count === 1 ? "1 app" : `${count} apps`),
      backToPublishers: "All Publishers",
      appsBy: (name) => `Apps by ${name}`,
      website: "Publisher Website",
      installAllButton: (count) => `Install all ${count}`,
      installAllDialogTitle: (count, name) => `Install all ${count} apps by ${name}`,
      installAllDialogSubtitle: (count, name) =>
        `Run this single command in your terminal to install all ${count} apps by ${name} from Flatport.`,
      installAllCommandLabel: (count) => `Install command (${count} apps)`,
    },
    tiersPage: {
      title: "Validation Tiers",
      lead: "Every app on Flatport is packaged, verified on real Linux hardware, and assigned a simple tier so you know at a glance how cleanly it runs and what permissions it asks for.",
      currentlyCount: (count, tier) => `${count} apps currently ${tier}`,
      goldIntro: "Works seamlessly out of the box with our tightest privacy sandbox.",
      goldBody: "Gold apps run natively on modern Linux desktops with crisp HiDPI scaling and require no extra host folder, keychain, or raw device permissions.",
      goldBullets: [
        "Hardware-tested on native Wayland with smooth scaling and desktop integration.",
        "Strict sandbox: files are accessed only through system file pickers you approve.",
        "Clean automated updates via Flatpak with upstream auto-updaters disabled.",
      ],
      silverIntro: "Works great natively, with specific reviewed system permissions.",
      silverBody: "Silver apps run natively just like Gold, but need one or more narrow permissions—such as saving login tokens in your system keychain, reading a dedicated Documents or Pictures folder, or accessing your webcam directly.",
      silverBullets: [
        "Hardware-tested on native Wayland.",
        "Every extra permission is audited by Flatport and explained in plain English on the app page.",
        "Upgraded to Gold automatically whenever upstream adopts stricter portals.",
      ],
      compatIntro: "Tested and works reliably using compatibility mode.",
      compatBody: "Compatible apps rely on legacy display compatibility (XWayland) or specialized hardware access because upstream does not yet offer native Wayland support.",
      compatBullets: [
        "Packaged and verified to install and launch cleanly through Flatpak.",
        "Minor quirks like fractional HiDPI scaling or clipboard sharing may differ from native apps.",
      ],
      baselineEyebrow: "Included with every app",
      baselineHeading: "Built-in safety standards across all tiers",
      baselineSubtitle: "Before any app receives a Gold, Silver, or Compatible badge, it passes our automated security and packaging checks.",
      baselineItems: [
        {
          title: "Sandboxed by default",
          desc: "Apps stay isolated in their container and can never run commands on your host or silently browse your home folder.",
        },
        {
          title: "Cryptographically signed",
          desc: "Every release and update is signed with dual keys and checksum-verified—never unverified first-launch installers.",
        },
        {
          title: "One clean update stream",
          desc: "Built-in auto-updaters are disabled so every app stays up to date cleanly and predictably through Flatpak.",
        },
        {
          title: "Verified on real hardware",
          desc: "Badges are backed by recorded launch verification on real Linux desktops—never self-declared by upstream.",
        },
      ],
      browseAll: (count) => `Browse all ${count} apps`,
    },
    setupPage: {
      title: "Install Flatport",
      lead: (count) =>
        `Flatport is a standard signed Flatpak OSTree repository. Add it once to install and update all ${count} verified apps alongside Flathub.`,
      step1Title: "Add the Flatport repository",
      step1BodyPrefix: "Run this command in your terminal, or download the ",
      step1BodySuffix: " manifest and open it with your software center.",
      step1CmdLabel: "Add system-wide or user remote",
      downloadManifest: "Download repo.flatpakrepo",
      step2Title: "Install and keep apps updated",
      step2Body: "Install any app by its ID, and receive signed binary delta updates automatically with standard Flatpak updates.",
      step2ExampleLabel: "Example: install Helium Browser",
      step2UpdateLabel: "Update all installed apps",
      endpointsTitle: "Repository Endpoints & Dual-Key GPG Signing",
      endpointsBodyPrefix: "Every commit, AppStream catalog, and OSTree summary on Flatport is signed with two independent RSA-4096 keys for zero-downtime key rotation. Both public keys are embedded in ",
      endpointsBodySuffix: ".",
      ostreeRemote: "OSTree Remote:",
      repoManifest: "Repo Manifest:",
      catalogJson: "Catalog JSON:",
      signingKey1: "Signing Key 1:",
      signingKey2: "Signing Key 2:",
      r2Footer: "Served globally over Cloudflare R2 with immutable content-addressed OSTree objects and static deltas.",
    },
  },
  fr: {
    nav: {
      catalog: "Catalogue",
      publishers: "Éditeurs",
      tiers: "Niveaux de validation",
      setup: "Installer Flatport",
      addRepo: "Ajouter le dépôt",
      themeLabel: "Basculer le mode sombre",
      languageLabel: "Langue",
    },
    footer: {
      tagline: "Catalogue Flatpak sélectionné, corrigé et vérifié sur matériel réel · Double signature GPG",
    },
    home: {
      eyebrow: "Dépôt Flatpak OSTree · Double signature GPG",
      titleLead: "Applications Linux sélectionnées,",
      titleAccent: "vérifiées sur matériel réel.",
      subtitle:
        "De vrais paquets Flatpak avec un bac à sable strict, testés nativement sur Wayland, compilés pour ARM64, et classés en niveaux Or, Argent et Compatible.",
      addRepoCta: "Ajouter le dépôt Flatport",
      howTiersWork: "Comprendre les niveaux",
      terminalSetup: "Installation en terminal",
      verifiedApps: "applications vérifiées",
      searchPlaceholder: "Rechercher une app, un développeur ou un identifiant...",
      all: "Tout",
      allCategories: "Toutes les catégories",
      supportsLocaleFilter: (langName) => `Disponible en ${langName}`,
      sortLabel: "Trier les applications",
      sortFeatured: "En vedette",
      sortRecentlyUpdated: "Mises à jour récentes",
      sortMostInstalled: "Les plus installées",
      sortMostStarred: "Les plus étoilées",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Mises à jour récentes",
      recentlyUpdatedSubtitle: "Dernières versions vérifiées sur Flatport",
      recentlyUpdatedAction: "Trier par date",
      showing: (shown, total) => `${shown} sur ${total} applications`,
      resetFilters: "Réinitialiser les filtres",
      emptyTitle: "Aucune application ne correspond à ces filtres.",
      emptySubtitle: "Essayez d'effacer la recherche ou de changer de niveau.",
    },
    tiers: {
      gold: {label: "Or", summary: "Fonctionne parfaitement dès l'installation avec notre bac à sable le plus strict."},
      silver: {label: "Argent", summary: "Fonctionne nativement, avec des permissions système vérifiées."},
      compatible: {label: "Compatible", summary: "Testée et fiable en mode de compatibilité."},
      pending: {label: "En attente", summary: "Nouvellement empaquetée ; en attente de vérification matérielle."},
    },
    categories: {
      "Media & Audio": "Média et audio",
      "Design & Photo": "Design et photo",
      "Developer Tools": "Outils de développement",
      Productivity: "Productivité",
      "Internet & Mail": "Internet et messagerie",
      Communication: "Communication",
      Utilities: "Utilitaires",
      "Reading & Notes": "Lecture et notes",
      "Desktop Apps": "Applications",
    },
    disclosures: {
      "secret-service-keyring": "Enregistre vos identifiants dans le trousseau du système",
      "documents-folder-access": "Peut accéder à votre dossier Documents",
      "pictures-folder-access": "Peut accéder à votre dossier Images",
      "videos-folder-access": "Peut accéder à votre dossier Vidéos",
      "music-folder-access": "Peut accéder à votre dossier Musique",
      "media-folders-access": "Peut accéder à vos dossiers multimédias (Documents, Images, Vidéos, Musique)",
      "direct-camera-v4l2": "Accès direct à la webcam (en attendant le support du portail Caméra)",
      "usb-license-dongle": "Accès USB pour les clés matérielles de licence",
      "xwayland-required": "Fonctionne en mode de compatibilité X11 (Wayland natif non pris en charge)",
      "proprietary-extra-data": "Télécharge le binaire officiel de l'éditeur à l'installation avec vérification SHA-256",
      "gpu-hardware-access": "Accès matériel direct au GPU pour le rendu ou le calcul",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "Trousseau système",
        reason: "Stocke vos sessions et jetons chiffrés dans le trousseau du bureau plutôt qu'en texte clair.",
      },
      "documents-folder-access": {
        title: "Dossier Documents",
        reason: "Permet d'ouvrir, d'enregistrer et d'organiser vos projets directement dans Documents.",
      },
      "pictures-folder-access": {
        title: "Dossier Images",
        reason: "Permet de parcourir, d'importer et d'exporter des images directement depuis Images.",
      },
      "videos-folder-access": {
        title: "Dossier Vidéos",
        reason: "Permet d'ouvrir et d'exporter des fichiers vidéo directement dans votre dossier Vidéos.",
      },
      "music-folder-access": {
        title: "Dossier Musique",
        reason: "Permet à l'application d'indexer et de lire votre bibliothèque audio locale dans Musique.",
      },
      "media-folders-access": {
        title: "Dossiers multimédias",
        reason: "Permet d'importer et d'enregistrer vos fichiers dans Documents, Images, Vidéos et Musique.",
      },
      "direct-camera-v4l2": {
        title: "Accès webcam",
        reason: "Nécessaire pour la visioconférence et la capture en attendant le support du portail Caméra.",
      },
      "usb-license-dongle": {
        title: "Clé USB de licence",
        reason: "Détecte votre clé matérielle de licence branchée en USB pour activer les fonctions pro.",
      },
      "xwayland-required": {
        title: "Mode d'affichage compatible",
        reason: "Affiche l'application via la compatibilité X11 car Wayland natif n'est pas encore pris en charge.",
      },
      "proprietary-extra-data": {
        title: "Téléchargement éditeur vérifié",
        reason: "Télécharge le paquet officiel à l'installation et vérifie son empreinte SHA-256 selon sa licence.",
      },
      "gpu-hardware-access": {
        title: "Accès matériel GPU",
        reason: "Utilise directement votre carte graphique pour l'accélération matérielle, l'encodage ou le calcul local.",
      },
    },
    copy: {copy: "Copier", copied: "Copié"},
    search: {
      trigger: "Rechercher…",
      triggerLabel: "Rechercher des applications et éditeurs",
      placeholder: "Rechercher apps, éditeurs, catégories ou App ID…",
      appsHeading: "Applications",
      featuredAppsHeading: "Applications en vedette",
      publishersHeading: "Éditeurs",
      emptyTitle: "Aucune application ni aucun éditeur trouvé",
      emptySubtitle: "Essayez un autre nom, une catégorie ou un App ID.",
      navigateHint: "Naviguer",
      openHint: "Ouvrir",
      closeHint: "Fermer",
      clearSearch: "Effacer la recherche",
      resultsCount: (count) => (count === 1 ? "1 résultat" : `${count} résultats`),
    },
    badge: {
      embedButton: "Intégrer le badge",
      dialogTitle: "Badge « Get it on Flatport »",
      dialogSubtitle: (name) =>
        `Ajoutez un badge officiel Flatport au README ou au site de ${name}.`,
      previewLabel: "Aperçu",
      lightSurface: "Fond clair",
      darkSurface: "Fond sombre",
      markdownLabel: "Markdown (README GitHub)",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "Retour au catalogue",
      by: "par",
      installApp: "Installer",
      installViaTerminal: "Installer par terminal",
      moreInstallOptions: "Plus d'options d'installation",
      copyInstallCommand: "Copier la commande d'installation",
      copyRunCommand: "Copier la commande de lancement",
      copyAppId: "Copier l'App ID",
      terminalInstructions: "Instructions d'installation terminal…",
      copiedInstallCommand: "Commande d'installation copiée",
      copiedRunCommand: "Commande de lancement copiée",
      copiedAppId: "App ID copié",
      userInstallToggleLabel: "Utilisateur actuel uniquement (--user)",
      userInstallToggleHint: "Installe uniquement pour votre compte, sans droits administrateur.",
      firstTimeRemoteDrawer: "Première fois ? Ajouter le dépôt Flatport",
      terminalDialogTitle: (name) => `Installer ${name} via le terminal`,
      terminalDialogSubtitle:
        "Exécutez cette commande dans votre terminal pour installer l'application directement depuis Flatport.",
      terminalDialogRemoteNote: "Vous n'avez pas encore ajouté le dépôt Flatport ?",
      whyFlatportTitle: "Pourquoi la version Flatport",
      developerApproved: "Approuvé par le développeur",
      developerApprovedTrust: "Approuvé par le développeur officiel",
      viewApprovalProof: "Voir la vérification",
      installLabel: "Installer avec Flatpak (après avoir ajouté le dépôt Flatport)",
      addRepoBtn: "Ajouter Flatport",
      setupGuideBtn: "Guide d'installation",
      about: (name) => `À propos de ${name}`,
      releaseNotes: "Notes de version",
      showOlderReleases: (n) =>
        n === 1 ? "Afficher 1 version précédente" : `Afficher ${n} versions précédentes`,
      hideOlderReleases: "Masquer les versions précédentes",
      trustTitle: "Confiance et vérification",
      hardwareTested: "Testée sur matériel réel par Flatport",
      nativeWayland: "Affichage natif du bureau (Wayland)",
      x11Compat: "Exécutée via le mode de compatibilité X11",
      strictSandbox: "Bac à sable strict (aucune permission hôte supplémentaire)",
      disclosedSandbox: "Bac à sable vérifié avec les permissions ci-dessous",
      worksOffline: "Fonctionne hors ligne",
      worksOfflineTrust: "Fonctionne hors ligne — aucun accès réseau accordé au bac à sable",
      provenanceTrust: {
        source: "Compilée depuis le code source public via CI transparente",
        repackaged: "Version officielle amont réempaquetée et signée par Flatport",
        "extra-data": "Télécharge le binaire officiel de l'éditeur à l'installation avec vérification SHA-256",
      },
      reviewedPermissions: "Permissions et remarques vérifiées",
      learnTiers: "Comment fonctionnent les niveaux Or, Argent et Compatible →",
      packageDetails: "Détails du paquet",
      appId: "Identifiant",
      packaging: "Distribution",
      packagingVendor: "Téléchargement éditeur vérifié",
      packagingHosted: "Hébergé par Flatport",
      provenance: "Provenance",
      provenanceLabel: {
        source: "Compilée des sources",
        repackaged: "Amont réempaqueté",
        "extra-data": "Binaire éditeur (SHA-256)",
      },
      autoUpdaters: "Mises à jour auto",
      autoUpdatersValue: "Désactivées · via Flatpak",
      architectures: "Architectures",
      runtime: "Environnement",
      languages: "Langues",
      languageCount: (count) => (count === 1 ? "1 langue" : `${count} langues`),
      englishOnly: "Anglais uniquement",
      viewLanguages: "Voir les langues prises en charge",
      supportsCurrentLanguage: (langName) => `Disponible en ${langName}`,
      languagesModalTitle: (name) => `Langues de ${name}`,
      languagesModalSubtitle: (count) =>
        `Traductions d'interface vérifiées incluses dans ce paquet (${count}).`,
      license: "Licence",
      proprietary: "Propriétaire",
      viewLicense: "Voir la licence",
      licenseModalTitle: (name) => `Licence de ${name}`,
      proprietaryNotice:
        "Cette application est un logiciel propriétaire distribué selon les conditions et le contrat de licence officiels de son éditeur. Le code source n'est pas sous licence libre.",
      openVendorTerms: "Lire les conditions officielles de l'éditeur",
      spdxReference: "Voir le texte complet de la licence SPDX",
      close: "Fermer",
      projectWebsite: "Site du projet",
      reportIssue: "Signaler un problème",
      viewManifest: "Voir le manifeste sur GitHub",
      reportPackagingIssue: "Signaler un problème d'empaquetage",
      buildProvenanceCi: "Provenance et builds CI",
      installs30dChip: (formatted) => `${formatted} installations / 30 j`,
      installsLast30Days: (count) => `${count.toLocaleString()} installations sur les 30 derniers jours`,
      retina: "Retina",
      zoom: "Agrandir",
      moreBy: (name) => `Autres apps de ${name}`,
      viewAllBy: "Voir la page éditeur →",
      similarApps: "Applications similaires",
      browseCatalog: "Parcourir tout le catalogue →",
    },
    publishersPage: {
      title: "Éditeurs",
      lead: "Découvrez les développeurs indépendants, équipes open source et éditeurs présents sur Flatport.",
      appCount: (count) => (count === 1 ? "1 application" : `${count} applications`),
      backToPublishers: "Tous les éditeurs",
      appsBy: (name) => `Applications par ${name}`,
      website: "Site de l'éditeur",
      installAllButton: (count) => `Tout installer (${count})`,
      installAllDialogTitle: (count, name) => `Installer les ${count} apps de ${name}`,
      installAllDialogSubtitle: (count, name) =>
        `Exécutez cette commande unique dans votre terminal pour installer les ${count} applications de ${name} depuis Flatport.`,
      installAllCommandLabel: (count) => `Commande d'installation (${count} apps)`,
    },
    tiersPage: {
      title: "Niveaux de validation",
      lead: "Chaque application sur Flatport est empaquetée, vérifiée sur du matériel Linux réel et classée dans un niveau clair afin de savoir immédiatement comment elle fonctionne et quelles permissions elle demande.",
      currentlyCount: (count, tier) => `${count} applications en niveau ${tier}`,
      goldIntro: "Fonctionne parfaitement dès l'installation avec notre bac à sable le plus strict.",
      goldBody: "Les applications Or fonctionnent nativement sur les bureaux Linux modernes avec une mise à l'échelle HiDPI nette et aucune permission supplémentaire sur vos dossiers ou périphériques.",
      goldBullets: [
        "Testée sur matériel réel en Wayland natif avec intégration bureau complète.",
        "Bac à sable strict : accès aux fichiers uniquement via les sélecteurs système que vous validez.",
        "Mises à jour automatiques propres via Flatpak sans mise à jour interne redondante.",
      ],
      silverIntro: "Fonctionne nativement, avec des permissions système vérifiées.",
      silverBody: "Les applications Argent tournent nativement comme le niveau Or, mais demandent une ou plusieurs permissions ciblées : trousseau système, dossier Documents/Images ou accès direct à la webcam.",
      silverBullets: [
        "Testée sur matériel réel en Wayland natif.",
        "Chaque permission supplémentaire est auditée par Flatport et expliquée clairement sur la fiche.",
        "Passage automatique au niveau Or dès que le projet adopte les portails stricts.",
      ],
      compatIntro: "Testée et fiable en mode de compatibilité.",
      compatBody: "Les applications Compatibles utilisent une couche de compatibilité d'affichage (XWayland) ou un accès matériel spécifique tant que l'éditeur ne propose pas Wayland nativement.",
      compatBullets: [
        "Empaquetée et vérifiée pour s'installer et se lancer proprement avec Flatpak.",
        "Certains détails comme la mise à l'échelle fractionnaire peuvent légèrement différer.",
      ],
      baselineEyebrow: "Inclus avec chaque application",
      baselineHeading: "Des garanties de sécurité communes à tous les niveaux",
      baselineSubtitle: "Avant d'obtenir un badge Or, Argent ou Compatible, chaque paquet passe nos contrôles automatisés.",
      baselineItems: [
        {
          title: "Isolée par défaut",
          desc: "Chaque application reste dans son bac à sable et ne peut ni exécuter de commandes hôtes ni parcourir votre dossier personnel.",
        },
        {
          title: "Signée cryptographiquement",
          desc: "Chaque version et mise à jour est signée par double clé et vérifiée par empreinte, sans installeur factice.",
        },
        {
          title: "Mises à jour unifiées",
          desc: "Les mises à jour internes sont désactivées afin que tout se mette à jour proprement via Flatpak.",
        },
        {
          title: "Vérifiée sur matériel réel",
          desc: "Chaque badge repose sur un test réel sur bureau Linux et jamais sur une simple déclaration.",
        },
      ],
      browseAll: (count) => `Parcourir les ${count} applications`,
    },
    setupPage: {
      title: "Installer Flatport",
      lead: (count) =>
        `Flatport est un dépôt Flatpak OSTree signé standard. Ajoutez-le une seule fois pour installer et mettre à jour les ${count} applications vérifiées aux côtés de Flathub.`,
      step1Title: "Ajouter le dépôt Flatport",
      step1BodyPrefix: "Exécutez cette commande dans votre terminal ou téléchargez le manifeste ",
      step1BodySuffix: " puis ouvrez-le avec votre logithèque.",
      step1CmdLabel: "Ajouter le dépôt distant",
      downloadManifest: "Télécharger repo.flatpakrepo",
      step2Title: "Installer et mettre à jour vos applications",
      step2Body: "Installez n'importe quelle application par son identifiant et recevez automatiquement les mises à jour delta signées.",
      step2ExampleLabel: "Exemple : installer Helium Browser",
      step2UpdateLabel: "Mettre à jour toutes les applications",
      endpointsTitle: "Points d'accès et double signature GPG",
      endpointsBodyPrefix: "Chaque commit, catalogue AppStream et résumé OSTree sur Flatport est signé avec deux clés RSA-4096 indépendantes pour une rotation sans interruption. Les deux clés publiques sont intégrées dans ",
      endpointsBodySuffix: ".",
      ostreeRemote: "Dépôt OSTree :",
      repoManifest: "Manifeste :",
      catalogJson: "Catalogue JSON :",
      signingKey1: "Clé de signature 1 :",
      signingKey2: "Clé de signature 2 :",
      r2Footer: "Distribué mondialement via Cloudflare R2 avec objets OSTree immuables et deltas statiques.",
    },
  },
  de: {
    nav: {
      catalog: "Katalog",
      publishers: "Anbieter",
      tiers: "Prüfstufen",
      setup: "Flatport einrichten",
      addRepo: "Quelle hinzufügen",
      themeLabel: "Dunkelmodus umschalten",
      languageLabel: "Sprache",
    },
    footer: {
      tagline: "Kuratierter, gepatchter und auf echter Hardware geprüfter Flatpak-Katalog · Dual-GPG-signiert",
    },
    home: {
      eyebrow: "OSTree-Flatpak-Repository · Dual-GPG-signiert",
      titleLead: "Kuratierte Linux-Desktop-Apps,",
      titleAccent: "auf Hardware geprüft.",
      subtitle:
        "Echte Flatpak-Pakete mit strengen Sandboxes, nativem Wayland-Test, ARM64-Builds und transparenten Gold-, Silber- und Kompatibel-Stufen.",
      addRepoCta: "Flatport-Quelle hinzufügen",
      howTiersWork: "So funktionieren Stufen",
      terminalSetup: "Terminal-Einrichtung",
      verifiedApps: "geprüfte Apps",
      searchPlaceholder: "Apps, Entwickler oder App-IDs durchsuchen...",
      all: "Alle",
      allCategories: "Alle Kategorien",
      supportsLocaleFilter: (langName) => `Auf ${langName}`,
      sortLabel: "Apps sortieren",
      sortFeatured: "Empfohlen",
      sortRecentlyUpdated: "Kürzlich aktualisiert",
      sortMostInstalled: "Am häufigsten installiert",
      sortMostStarred: "Meiste Sterne",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Kürzlich aktualisiert",
      recentlyUpdatedSubtitle: "Neueste geprüfte Releases auf Flatport",
      recentlyUpdatedAction: "Nach Datum sortieren",
      showing: (shown, total) => `${shown} von ${total} Apps`,
      resetFilters: "Filter zurücksetzen",
      emptyTitle: "Keine Apps entsprechen diesen Filtern.",
      emptySubtitle: "Suche leeren oder andere Prüfstufe wählen.",
    },
    tiers: {
      gold: {label: "Gold", summary: "Läuft sofort nahtlos mit unserer strengsten Datenschutz-Sandbox."},
      silver: {label: "Silber", summary: "Läuft nativ mit gezielten, geprüften Systemberechtigungen."},
      compatible: {label: "Kompatibel", summary: "Getestet und zuverlässig im Kompatibilitätsmodus."},
      pending: {label: "Ausstehend", summary: "Neu paketiert; Hardware-Prüfung steht aus."},
    },
    categories: {
      "Media & Audio": "Medien & Audio",
      "Design & Photo": "Design & Foto",
      "Developer Tools": "Entwicklung",
      Productivity: "Produktivität",
      "Internet & Mail": "Internet & Mail",
      Communication: "Kommunikation",
      Utilities: "Werkzeuge",
      "Reading & Notes": "Lesen & Notizen",
      "Desktop Apps": "Desktop-Apps",
    },
    disclosures: {
      "secret-service-keyring": "Speichert Zugangsdaten im System-Schlüsselbund",
      "documents-folder-access": "Zugriff auf den Ordner Dokumente",
      "pictures-folder-access": "Zugriff auf den Ordner Bilder",
      "videos-folder-access": "Zugriff auf den Ordner Videos",
      "music-folder-access": "Zugriff auf den Ordner Musik",
      "media-folders-access": "Zugriff auf Medienordner (Dokumente, Bilder, Videos, Musik)",
      "direct-camera-v4l2": "Direkter Webcam-Zugriff (bis das Kamera-Portal unterstützt wird)",
      "usb-license-dongle": "USB-Zugriff für Hardware-Lizenzdongles",
      "xwayland-required": "Läuft im X11-Kompatibilitätsmodus (kein natives Wayland)",
      "proprietary-extra-data": "Lädt bei der Installation die offizielle Herstellerdatei mit SHA-256-Prüfung",
      "gpu-hardware-access": "Direkter GPU-Hardwarezugriff für Grafikbeschleunigung oder Compute",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "System-Schlüsselbund",
        reason: "Speichert Anmeldesitzungen und Tokens verschlüsselt im Schlüsselbund statt im Klartext.",
      },
      "documents-folder-access": {
        title: "Ordner Dokumente",
        reason: "Ermöglicht das Öffnen, Speichern und Organisieren von Projekten direkt im Ordner Dokumente.",
      },
      "pictures-folder-access": {
        title: "Ordner Bilder",
        reason: "Ermöglicht das Durchsuchen, Importieren und Exportieren von Bildern direkt aus dem Ordner Bilder.",
      },
      "videos-folder-access": {
        title: "Ordner Videos",
        reason: "Ermöglicht das direkte Öffnen und Exportieren von Videodateien im Ordner Videos.",
      },
      "music-folder-access": {
        title: "Ordner Musik",
        reason: "Ermöglicht das Einlesen und Abspielen deiner lokalen Musikbibliothek im Ordner Musik.",
      },
      "media-folders-access": {
        title: "Medienordner",
        reason: "Ermöglicht das Importieren und Speichern von Dateien in Dokumente, Bilder, Videos und Musik.",
      },
      "direct-camera-v4l2": {
        title: "Webcam-Zugriff",
        reason: "Wird für Videoanrufe und Kameraaufnahmen benötigt, bis das Standard-Kameraportal unterstützt wird.",
      },
      "usb-license-dongle": {
        title: "USB-Lizenzdongle",
        reason: "Erkennt deinen angeschlossenen USB-Lizenzschlüssel zum Freischalten von Pro-Funktionen.",
      },
      "xwayland-required": {
        title: "Kompatibilitäts-Anzeigemodus",
        reason: "Zeigt Fenster über X11-Kompatibilität an, da die App noch kein natives Wayland unterstützt.",
      },
      "proprietary-extra-data": {
        title: "Geprüfter Hersteller-Download",
        reason: "Lädt das offizielle Herstellerpaket bei der Installation herunter und prüft die SHA-256-Prüfsumme.",
      },
      "gpu-hardware-access": {
        title: "GPU-Hardwarezugriff",
        reason: "Nutzt deine Grafikkarte direkt für hardwarebeschleunigtes Rendering, Encoding oder lokales Compute.",
      },
    },
    copy: {copy: "Kopieren", copied: "Kopiert"},
    search: {
      trigger: "Suchen…",
      triggerLabel: "Apps und Anbieter durchsuchen",
      placeholder: "Apps, Anbieter, Kategorien oder App-IDs suchen…",
      appsHeading: "Apps",
      featuredAppsHeading: "Empfohlene Apps",
      publishersHeading: "Anbieter",
      emptyTitle: "Keine passenden Apps oder Anbieter",
      emptySubtitle: "Versuche einen anderen Namen, eine Kategorie oder App-ID.",
      navigateHint: "Navigieren",
      openHint: "Öffnen",
      closeHint: "Schließen",
      clearSearch: "Suche leeren",
      resultsCount: (count) => (count === 1 ? "1 Ergebnis" : `${count} Ergebnisse`),
    },
    badge: {
      embedButton: "Badge einbetten",
      dialogTitle: "„Get it on Flatport“-Badge",
      dialogSubtitle: (name) =>
        `Füge ein offizielles Flatport-Badge zur README oder Website von ${name} hinzu.`,
      previewLabel: "Vorschau",
      lightSurface: "Heller Hintergrund",
      darkSurface: "Dunkler Hintergrund",
      markdownLabel: "Markdown (GitHub-README)",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "Zurück zum Katalog",
      by: "von",
      installApp: "Installieren",
      installViaTerminal: "Über Terminal installieren",
      moreInstallOptions: "Weitere Installationsoptionen",
      copyInstallCommand: "Installationsbefehl kopieren",
      copyRunCommand: "Startbefehl kopieren",
      copyAppId: "App-ID kopieren",
      terminalInstructions: "Terminal-Anleitung…",
      copiedInstallCommand: "Installationsbefehl kopiert",
      copiedRunCommand: "Startbefehl kopiert",
      copiedAppId: "App-ID kopiert",
      userInstallToggleLabel: "Nur aktueller Benutzer (--user)",
      userInstallToggleHint: "Installiert für dein Konto ohne Administratorrechte.",
      firstTimeRemoteDrawer: "Zum ersten Mal hier? Flatport-Quelle hinzufügen",
      terminalDialogTitle: (name) => `${name} über das Terminal installieren`,
      terminalDialogSubtitle:
        "Führe diesen Befehl im Terminal aus, um die App direkt aus dem Flatport-Repository zu installieren.",
      terminalDialogRemoteNote: "Flatport-Quelle noch nicht hinzugefügt?",
      whyFlatportTitle: "Warum der Flatport-Build",
      developerApproved: "Vom Entwickler bestätigt",
      developerApprovedTrust: "Vom offiziellen Entwickler bestätigt",
      viewApprovalProof: "Nachweis ansehen",
      installLabel: "Mit Flatpak installieren (nach Hinzufügen der Flatport-Quelle)",
      addRepoBtn: "Flatport hinzufügen",
      setupGuideBtn: "Anleitung",
      about: (name) => `Über ${name}`,
      releaseNotes: "Versionshinweise",
      showOlderReleases: (n) =>
        n === 1 ? "1 ältere Version anzeigen" : `${n} ältere Versionen anzeigen`,
      hideOlderReleases: "Ältere Versionen ausblenden",
      trustTitle: "Vertrauen & Prüfung",
      hardwareTested: "Auf Hardware geprüft von Flatport",
      nativeWayland: "Native Desktop-Anzeige (Wayland)",
      x11Compat: "Läuft im X11-Kompatibilitätsmodus",
      strictSandbox: "Strengste Datenschutz-Sandbox (keine zusätzlichen Host-Rechte)",
      disclosedSandbox: "Geprüfte Sandbox mit den unten genannten Berechtigungen",
      worksOffline: "Offline nutzbar",
      worksOfflineTrust: "Funktioniert offline — kein Internetzugriff in der Sandbox",
      provenanceTrust: {
        source: "Aus öffentlichem Quellcode in transparenter CI gebaut",
        repackaged: "Offizielles Upstream-Release von Flatport neu paketiert & signiert",
        "extra-data": "Lädt bei der Installation das offizielle Herstellerpaket mit SHA-256-Prüfung",
      },
      reviewedPermissions: "Geprüfte Berechtigungen & Hinweise",
      learnTiers: "Wie Gold, Silber & Kompatibel funktionieren →",
      packageDetails: "Paketdetails",
      appId: "App-ID",
      packaging: "Paketierung",
      packagingVendor: "Geprüfter Hersteller-Download",
      packagingHosted: "Flatport-gehostet",
      provenance: "Herkunft",
      provenanceLabel: {
        source: "Aus Quellcode gebaut",
        repackaged: "Upstream neu paketiert",
        "extra-data": "Herstellerpaket (SHA-256)",
      },
      autoUpdaters: "Auto-Updater",
      autoUpdatersValue: "Deaktiviert · Updates via Flatpak",
      architectures: "Architekturen",
      runtime: "Laufzeitumgebung",
      languages: "Sprachen",
      languageCount: (count) => (count === 1 ? "1 Sprache" : `${count} Sprachen`),
      englishOnly: "Nur Englisch",
      viewLanguages: "Unterstützte Sprachen anzeigen",
      supportsCurrentLanguage: (langName) => `Auf ${langName} verfügbar`,
      languagesModalTitle: (name) => `Sprachen von ${name}`,
      languagesModalSubtitle: (count) =>
        `Geprüfte Oberflächen-Übersetzungen in diesem Paket (${count}).`,
      license: "Lizenz",
      proprietary: "Proprietär",
      viewLicense: "Lizenz anzeigen",
      licenseModalTitle: (name) => `Lizenz für ${name}`,
      proprietaryNotice:
        "Diese Anwendung ist proprietäre Software und unterliegt den offiziellen Lizenz- und Nutzungsbedingungen des Herstellers. Der Quellcode steht nicht unter einer freien Lizenz.",
      openVendorTerms: "Offizielle Lizenzbedingungen öffnen",
      spdxReference: "Vollständigen SPDX-Lizenztext ansehen",
      close: "Schließen",
      projectWebsite: "Projekt-Website",
      reportIssue: "Problem melden",
      viewManifest: "Manifest auf GitHub ansehen",
      reportPackagingIssue: "Paketierungsproblem melden",
      buildProvenanceCi: "Build-Herkunft & CI-Läufe",
      installs30dChip: (formatted) => `${formatted} Installationen / 30 T.`,
      installsLast30Days: (count) => `${count.toLocaleString()} Installationen in den letzten 30 Tagen`,
      retina: "Retina",
      zoom: "Vergrößern",
      moreBy: (name) => `Mehr von ${name}`,
      viewAllBy: "Anbieterseite ansehen →",
      similarApps: "Ähnliche Apps",
      browseCatalog: "Gesamten Katalog ansehen →",
    },
    publishersPage: {
      title: "Anbieter",
      lead: "Entdecke die Entwickler, Open-Source-Teams und Unternehmen hinter den Apps auf Flatport.",
      appCount: (count) => (count === 1 ? "1 App" : `${count} Apps`),
      backToPublishers: "Alle Anbieter",
      appsBy: (name) => `Apps von ${name}`,
      website: "Anbieter-Website",
      installAllButton: (count) => `Alle ${count} installieren`,
      installAllDialogTitle: (count, name) => `Alle ${count} Apps von ${name} installieren`,
      installAllDialogSubtitle: (count, name) =>
        `Führe diesen Befehl im Terminal aus, um alle ${count} Apps von ${name} über Flatport zu installieren.`,
      installAllCommandLabel: (count) => `Installationsbefehl (${count} Apps)`,
    },
    tiersPage: {
      title: "Prüfstufen",
      lead: "Jede App auf Flatport wird auf echter Linux-Hardware getestet und erhält eine klare Stufe, damit du sofort siehst, wie sauber sie läuft und welche Rechte sie benötigt.",
      currentlyCount: (count, tier) => `${count} Apps aktuell ${tier}`,
      goldIntro: "Läuft sofort nahtlos mit unserer strengsten Datenschutz-Sandbox.",
      goldBody: "Gold-Apps laufen nativ auf modernen Linux-Desktops mit scharfer HiDPI-Skalierung und benötigen keine zusätzlichen Ordner-, Schlüsselbund- oder Geräteberechtigungen.",
      goldBullets: [
        "Auf echter Hardware nativ unter Wayland getestet.",
        "Strenge Sandbox: Dateizugriff nur über von dir gewählte Systemdialoge.",
        "Saubere automatische Updates über Flatpak ohne interne Auto-Updater.",
      ],
      silverIntro: "Läuft nativ mit gezielten, geprüften Systemberechtigungen.",
      silverBody: "Silber-Apps laufen nativ wie Gold, benötigen jedoch eng begrenzte Berechtigungen wie den System-Schlüsselbund, den Dokumente-Ordner oder direkten Webcam-Zugriff.",
      silverBullets: [
        "Auf echter Hardware nativ unter Wayland getestet.",
        "Jede zusätzliche Berechtigung ist geprüft und verständlich auf der App-Seite erklärt.",
        "Wird automatisch zu Gold hochgestuft, sobald strengere Portale unterstützt werden.",
      ],
      compatIntro: "Getestet und zuverlässig im Kompatibilitätsmodus.",
      compatBody: "Kompatible Apps nutzen den XWayland-Kompatibilitätsmodus oder speziellen Hardwarezugriff, solange kein natives Wayland verfügbar ist.",
      compatBullets: [
        "Saubere Installation und Start über Flatpak verifiziert.",
        "Kleinere Unterschiede bei fraktionaler Skalierung oder Zwischenablage sind möglich.",
      ],
      baselineEyebrow: "Standard bei jeder App",
      baselineHeading: "Eingebaute Sicherheitsstandards auf allen Stufen",
      baselineSubtitle: "Bevor eine App Gold, Silber oder Kompatibel erhält, besteht sie unsere automatisierten Sicherheitsprüfungen.",
      baselineItems: [
        {
          title: "Standardmäßig isoliert",
          desc: "Apps bleiben in ihrer Sandbox und können weder Host-Befehle ausführen noch heimlich dein Home-Verzeichnis durchsuchen.",
        },
        {
          title: "Kryptografisch signiert",
          desc: "Jede Version und jedes Update wird doppelt signiert und per Prüfsumme verifiziert – keine ungeprüften Stub-Installer.",
        },
        {
          title: "Ein sauberer Update-Kanal",
          desc: "Eingebaute Auto-Updater sind deaktiviert, damit alle Apps sauber und planbar über Flatpak aktualisiert werden.",
        },
        {
          title: "Auf echter Hardware geprüft",
          desc: "Jede Stufe basiert auf dokumentierten Tests auf echten Linux-Desktops.",
        },
      ],
      browseAll: (count) => `Alle ${count} Apps ansehen`,
    },
    setupPage: {
      title: "Flatport einrichten",
      lead: (count) =>
        `Flatport ist ein reguläres signiertes Flatpak-OSTree-Repository. Einmal hinzufügen genügt, um alle ${count} geprüften Apps neben Flathub zu installieren.`,
      step1Title: "Flatport-Quelle hinzufügen",
      step1BodyPrefix: "Führe diesen Befehl im Terminal aus oder lade ",
      step1BodySuffix: " herunter und öffne die Datei in deiner Software-Verwaltung.",
      step1CmdLabel: "Remote-Repository hinzufügen",
      downloadManifest: "repo.flatpakrepo herunterladen",
      step2Title: "Apps installieren und aktuell halten",
      step2Body: "Installiere jede App über ihre ID und erhalte automatisch signierte Delta-Updates.",
      step2ExampleLabel: "Beispiel: Helium Browser installieren",
      step2UpdateLabel: "Alle installierten Apps aktualisieren",
      endpointsTitle: "Endpunkte & Dual-Key GPG-Signatur",
      endpointsBodyPrefix: "Jeder Commit, AppStream-Katalog und jede OSTree-Zusammenfassung wird mit zwei unabhängigen RSA-4096-Schlüsseln signiert. Beide öffentlichen Schlüssel sind enthalten in ",
      endpointsBodySuffix: ".",
      ostreeRemote: "OSTree-Remote:",
      repoManifest: "Repo-Manifest:",
      catalogJson: "Katalog-JSON:",
      signingKey1: "Signierschlüssel 1:",
      signingKey2: "Signierschlüssel 2:",
      r2Footer: "Weltweit über Cloudflare R2 mit unveränderlichen OSTree-Objekten und statischen Deltas ausgeliefert.",
    },
  },
  es: {
    nav: {
      catalog: "Catálogo",
      publishers: "Editores",
      tiers: "Niveles",
      setup: "Instalar Flatport",
      addRepo: "Añadir repositorio",
      themeLabel: "Cambiar modo oscuro",
      languageLabel: "Idioma",
    },
    footer: {
      tagline: "Catálogo Flatpak curado, parcheado y verificado en hardware real · Doble firma GPG",
    },
    home: {
      eyebrow: "Repositorio Flatpak OSTree · Doble firma GPG",
      titleLead: "Apps de escritorio Linux curadas,",
      titleAccent: "verificadas en hardware.",
      subtitle:
        "Paquetes Flatpak reales con aislamiento estricto, pruebas nativas en Wayland, compilaciones ARM64 y niveles transparentes Oro, Plata y Compatible.",
      addRepoCta: "Añadir repositorio Flatport",
      howTiersWork: "Cómo funcionan los niveles",
      terminalSetup: "Instalación por terminal",
      verifiedApps: "apps verificadas",
      searchPlaceholder: "Buscar apps, desarrolladores o App ID...",
      all: "Todas",
      allCategories: "Todas las categorías",
      supportsLocaleFilter: (langName) => `Disponible en ${langName}`,
      sortLabel: "Ordenar apps",
      sortFeatured: "Destacadas",
      sortRecentlyUpdated: "Actualizadas recientemente",
      sortMostInstalled: "Más instaladas",
      sortMostStarred: "Más estrellas",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Actualizadas recientemente",
      recentlyUpdatedSubtitle: "Últimas versiones verificadas en Flatport",
      recentlyUpdatedAction: "Ordenar por recientes",
      showing: (shown, total) => `Mostrando ${shown} de ${total} apps`,
      resetFilters: "Restablecer filtros",
      emptyTitle: "Ninguna app coincide con esos filtros.",
      emptySubtitle: "Prueba limpiando la búsqueda o cambiando de nivel.",
    },
    tiers: {
      gold: {label: "Oro", summary: "Funciona perfectamente desde el primer momento con el aislamiento más estricto."},
      silver: {label: "Plata", summary: "Funciona de forma nativa con permisos específicos revisados."},
      compatible: {label: "Compatible", summary: "Probada y fiable mediante modo de compatibilidad."},
      pending: {label: "Pendiente", summary: "Recién empaquetada; pendiente de verificación."},
    },
    categories: {
      "Media & Audio": "Audio y vídeo",
      "Design & Photo": "Diseño y foto",
      "Developer Tools": "Desarrollo",
      Productivity: "Productividad",
      "Internet & Mail": "Internet y correo",
      Communication: "Comunicación",
      Utilities: "Utilidades",
      "Reading & Notes": "Lectura y notas",
      "Desktop Apps": "Aplicaciones",
    },
    disclosures: {
      "secret-service-keyring": "Guarda tus credenciales en el llavero del sistema",
      "documents-folder-access": "Puede acceder a tu carpeta Documentos",
      "pictures-folder-access": "Puede acceder a tu carpeta Imágenes",
      "videos-folder-access": "Puede acceder a tu carpeta Vídeos",
      "music-folder-access": "Puede acceder a tu carpeta Música",
      "media-folders-access": "Puede acceder a tus carpetas multimedia (Documentos, Imágenes, Vídeos, Música)",
      "direct-camera-v4l2": "Acceso directo a la cámara web (hasta que soporte el portal de Cámara)",
      "usb-license-dongle": "Acceso USB para llaves de licencia de hardware",
      "xwayland-required": "Se ejecuta en modo de compatibilidad X11 (aún sin Wayland nativo)",
      "proprietary-extra-data": "Descarga el binario oficial del fabricante al instalar con verificación SHA-256",
      "gpu-hardware-access": "Acceso directo al hardware de la GPU para gráficos o cómputo",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "Llavero del sistema",
        reason: "Guarda tus sesiones y tokens cifrados en el llavero del escritorio en lugar de texto plano.",
      },
      "documents-folder-access": {
        title: "Carpeta Documentos",
        reason: "Permite abrir, guardar y organizar proyectos directamente dentro de tu carpeta Documentos.",
      },
      "pictures-folder-access": {
        title: "Carpeta Imágenes",
        reason: "Permite explorar, importar y exportar imágenes directamente desde tu carpeta Imágenes.",
      },
      "videos-folder-access": {
        title: "Carpeta Vídeos",
        reason: "Permite abrir y exportar archivos de vídeo directamente en tu carpeta Vídeos.",
      },
      "music-folder-access": {
        title: "Carpeta Música",
        reason: "Permite explorar y reproducir tu biblioteca local de audio dentro de tu carpeta Música.",
      },
      "media-folders-access": {
        title: "Carpetas multimedia",
        reason: "Permite importar y guardar archivos en tus carpetas Documentos, Imágenes, Vídeos y Música.",
      },
      "direct-camera-v4l2": {
        title: "Acceso a cámara web",
        reason: "Necesario para videollamadas y captura hasta que la app adopte el portal estándar de cámara.",
      },
      "usb-license-dongle": {
        title: "Llave USB de licencia",
        reason: "Detecta tu llave física de licencia conectada por USB para activar funciones profesionales.",
      },
      "xwayland-required": {
        title: "Modo de pantalla compatible",
        reason: "Muestra las ventanas mediante compatibilidad X11 porque la app aún no soporta Wayland nativo.",
      },
      "proprietary-extra-data": {
        title: "Descarga oficial verificada",
        reason: "Descarga el paquete oficial del fabricante al instalar y verifica su suma SHA-256 según su licencia.",
      },
      "gpu-hardware-access": {
        title: "Acceso de hardware GPU",
        reason: "Usa tu tarjeta gráfica directamente para renderizado acelerado, codificación o cómputo local.",
      },
    },
    copy: {copy: "Copiar", copied: "Copiado"},
    search: {
      trigger: "Buscar…",
      triggerLabel: "Buscar aplicaciones y editores",
      placeholder: "Buscar apps, editores, categorías o App ID…",
      appsHeading: "Aplicaciones",
      featuredAppsHeading: "Aplicaciones destacadas",
      publishersHeading: "Editores",
      emptyTitle: "No se encontraron apps ni editores",
      emptySubtitle: "Prueba con otro nombre, categoría o App ID.",
      navigateHint: "Navegar",
      openHint: "Abrir",
      closeHint: "Cerrar",
      clearSearch: "Limpiar búsqueda",
      resultsCount: (count) => (count === 1 ? "1 resultado" : `${count} resultados`),
    },
    badge: {
      embedButton: "Insertar insignia",
      dialogTitle: "Insignia «Get it on Flatport»",
      dialogSubtitle: (name) =>
        `Añade una insignia oficial de Flatport al README o sitio web de ${name}.`,
      previewLabel: "Vista previa",
      lightSurface: "Fondo claro",
      darkSurface: "Fondo oscuro",
      markdownLabel: "Markdown (README de GitHub)",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "Volver al catálogo",
      by: "por",
      installApp: "Instalar",
      installViaTerminal: "Instalar por terminal",
      moreInstallOptions: "Más opciones de instalación",
      copyInstallCommand: "Copiar comando de instalación",
      copyRunCommand: "Copiar comando de ejecución",
      copyAppId: "Copiar App ID",
      terminalInstructions: "Instrucciones de terminal…",
      copiedInstallCommand: "Comando de instalación copiado",
      copiedRunCommand: "Comando de ejecución copiado",
      copiedAppId: "App ID copiado",
      userInstallToggleLabel: "Solo usuario actual (--user)",
      userInstallToggleHint: "Instala solo para tu cuenta, sin permisos de administrador.",
      firstTimeRemoteDrawer: "¿Primera vez? Añadir repositorio Flatport",
      terminalDialogTitle: (name) => `Instalar ${name} por terminal`,
      terminalDialogSubtitle:
        "Ejecuta este comando en tu terminal para instalarla directamente desde el repositorio Flatport.",
      terminalDialogRemoteNote: "¿Todavía no has añadido el repositorio Flatport?",
      whyFlatportTitle: "Por qué la compilación de Flatport",
      developerApproved: "Aprobada por el desarrollador",
      developerApprovedTrust: "Aprobada por el desarrollador original",
      viewApprovalProof: "Ver verificación",
      installLabel: "Instalar con Flatpak (tras añadir el repositorio Flatport)",
      addRepoBtn: "Añadir Flatport",
      setupGuideBtn: "Guía de instalación",
      about: (name) => `Acerca de ${name}`,
      releaseNotes: "Notas de la versión",
      showOlderReleases: (n) =>
        n === 1 ? "Mostrar 1 versión anterior" : `Mostrar ${n} versiones anteriores`,
      hideOlderReleases: "Ocultar versiones anteriores",
      trustTitle: "Confianza y verificación",
      hardwareTested: "Probada en hardware real por Flatport",
      nativeWayland: "Soporte nativo de escritorio (Wayland)",
      x11Compat: "Se ejecuta en modo de compatibilidad X11",
      strictSandbox: "Aislamiento estricto (sin permisos extra en el sistema)",
      disclosedSandbox: "Aislamiento revisado con los permisos indicados abajo",
      worksOffline: "Funciona sin conexión",
      worksOfflineTrust: "Funciona sin conexión — sin acceso a internet en el aislamiento",
      provenanceTrust: {
        source: "Compilada desde código fuente público en CI transparente",
        repackaged: "Lanzamiento oficial reempaquetado y firmado por Flatport",
        "extra-data": "Descarga el binario oficial del fabricante al instalar con verificación SHA-256",
      },
      reviewedPermissions: "Permisos y notas revisadas",
      learnTiers: "Cómo funcionan Oro, Plata y Compatible →",
      packageDetails: "Detalles del paquete",
      appId: "ID de la app",
      packaging: "Empaquetado",
      packagingVendor: "Descarga oficial verificada",
      packagingHosted: "Alojado por Flatport",
      provenance: "Procedencia",
      provenanceLabel: {
        source: "Compilada de fuentes",
        repackaged: "Oficial reempaquetada",
        "extra-data": "Binario oficial (SHA-256)",
      },
      autoUpdaters: "Autoactualizadores",
      autoUpdatersValue: "Desactivados · vía Flatpak",
      architectures: "Arquitecturas",
      runtime: "Entorno",
      languages: "Idiomas",
      languageCount: (count) => (count === 1 ? "1 idioma" : `${count} idiomas`),
      englishOnly: "Solo inglés",
      viewLanguages: "Ver idiomas compatibles",
      supportsCurrentLanguage: (langName) => `Disponible en ${langName}`,
      languagesModalTitle: (name) => `Idiomas de ${name}`,
      languagesModalSubtitle: (count) =>
        `Traducciones de interfaz verificadas incluidas en este paquete (${count}).`,
      license: "Licencia",
      proprietary: "Propietaria",
      viewLicense: "Ver licencia",
      licenseModalTitle: (name) => `Licencia de ${name}`,
      proprietaryNotice:
        "Esta aplicación es software propietario distribuido bajo los términos y el acuerdo de licencia oficiales del fabricante. El código fuente no tiene licencia abierta para modificación o redistribución.",
      openVendorTerms: "Leer los términos y licencia oficiales",
      spdxReference: "Ver texto completo de la licencia SPDX",
      close: "Cerrar",
      projectWebsite: "Sitio del proyecto",
      reportIssue: "Reportar un problema",
      viewManifest: "Ver manifiesto en GitHub",
      reportPackagingIssue: "Reportar problema de empaquetado",
      buildProvenanceCi: "Procedencia y compilaciones CI",
      installs30dChip: (formatted) => `${formatted} instalaciones / 30 d`,
      installsLast30Days: (count) => `${count.toLocaleString()} instalaciones en los últimos 30 días`,
      retina: "Retina",
      zoom: "Ampliar",
      moreBy: (name) => `Más de ${name}`,
      viewAllBy: "Ver página del editor →",
      similarApps: "Aplicaciones similares",
      browseCatalog: "Explorar todo el catálogo →",
    },
    publishersPage: {
      title: "Editores",
      lead: "Explora los desarrolladores independientes, equipos de código abierto y empresas presentes en Flatport.",
      appCount: (count) => (count === 1 ? "1 app" : `${count} apps`),
      backToPublishers: "Todos los editores",
      appsBy: (name) => `Apps de ${name}`,
      website: "Sitio del editor",
      installAllButton: (count) => `Instalar las ${count}`,
      installAllDialogTitle: (count, name) => `Instalar las ${count} apps de ${name}`,
      installAllDialogSubtitle: (count, name) =>
        `Ejecuta este comando en tu terminal para instalar las ${count} apps de ${name} desde Flatport.`,
      installAllCommandLabel: (count) => `Comando de instalación (${count} apps)`,
    },
    tiersPage: {
      title: "Niveles de validación",
      lead: "Cada aplicación en Flatport se empaqueta, se verifica en hardware Linux real y recibe un nivel sencillo para que sepas de un vistazo qué esperar.",
      currentlyCount: (count, tier) => `${count} apps actualmente en ${tier}`,
      goldIntro: "Funciona perfectamente desde el primer momento con el aislamiento más estricto.",
      goldBody: "Las apps Oro se ejecutan de forma nativa en escritorios Linux modernos con escalado HiDPI nítido y sin permisos adicionales de carpetas o dispositivos.",
      goldBullets: [
        "Probada en hardware real sobre Wayland nativo.",
        "Aislamiento estricto: acceso a archivos solo mediante selectores del sistema.",
        "Actualizaciones limpias con Flatpak y actualizadores internos desactivados.",
      ],
      silverIntro: "Funciona de forma nativa con permisos específicos revisados.",
      silverBody: "Las apps Plata corren de forma nativa como Oro, pero solicitan uno o más permisos acotados como el llavero del sistema, Documentos o acceso directo a cámara.",
      silverBullets: [
        "Probada en hardware real sobre Wayland nativo.",
        "Cada permiso extra es auditado por Flatport y explicado claramente.",
        "Asciende a Oro automáticamente cuando el proyecto adopta portales más estrictos.",
      ],
      compatIntro: "Probada y fiable mediante modo de compatibilidad.",
      compatBody: "Las apps Compatibles utilizan modo de compatibilidad XWayland o acceso de hardware específico mientras no exista soporte nativo de Wayland.",
      compatBullets: [
        "Empaquetada y verificada para instalar y abrir sin problemas vía Flatpak.",
        "Pequeños detalles como el escalado fraccionario pueden variar respecto a apps nativas.",
      ],
      baselineEyebrow: "Incluido en cada aplicación",
      baselineHeading: "Estándares de seguridad en todos los niveles",
      baselineSubtitle: "Antes de recibir una insignia Oro, Plata o Compatible, cada app supera nuestras comprobaciones automatizadas.",
      baselineItems: [
        {
          title: "Aislada por defecto",
          desc: "Las apps permanecen dentro de su contenedor y no pueden ejecutar comandos en el sistema ni leer tu carpeta personal.",
        },
        {
          title: "Firmada criptográficamente",
          desc: "Cada versión y actualización lleva doble firma y verificación de suma, sin instaladores opacos.",
        },
        {
          title: "Un solo flujo de actualizaciones",
          desc: "Los actualizadores internos se desactivan para que todo se actualice de forma limpia con Flatpak.",
        },
        {
          title: "Probada en hardware real",
          desc: "Cada insignia se respalda con verificación documentada en escritorios Linux reales.",
        },
      ],
      browseAll: (count) => `Explorar las ${count} apps`,
    },
    setupPage: {
      title: "Instalar Flatport",
      lead: (count) =>
        `Flatport es un repositorio Flatpak OSTree firmado estándar. Añádelo una sola vez para instalar y actualizar las ${count} apps verificadas junto a Flathub.`,
      step1Title: "Añadir el repositorio Flatport",
      step1BodyPrefix: "Ejecuta este comando en tu terminal o descarga el manifiesto ",
      step1BodySuffix: " y ábrelo con tu centro de software.",
      step1CmdLabel: "Añadir repositorio remoto",
      downloadManifest: "Descargar repo.flatpakrepo",
      step2Title: "Instalar y mantener las apps al día",
      step2Body: "Instala cualquier app con su ID y recibe actualizaciones delta firmadas automáticamente.",
      step2ExampleLabel: "Ejemplo: instalar Helium Browser",
      step2UpdateLabel: "Actualizar todas las apps instaladas",
      endpointsTitle: "Endpoints y doble firma GPG",
      endpointsBodyPrefix: "Cada commit, catálogo AppStream y resumen OSTree en Flatport está firmado con dos claves RSA-4096 independientes. Ambas claves públicas están incluidas en ",
      endpointsBodySuffix: ".",
      ostreeRemote: "Remoto OSTree:",
      repoManifest: "Manifiesto:",
      catalogJson: "Catálogo JSON:",
      signingKey1: "Clave de firma 1:",
      signingKey2: "Clave de firma 2:",
      r2Footer: "Servido globalmente desde Cloudflare R2 con objetos OSTree inmutables y deltas estáticos.",
    },
  },
  ja: {
    nav: {
      catalog: "カタログ",
      publishers: "パブリッシャー",
      tiers: "検証ティア",
      setup: "セットアップ",
      addRepo: "リポジトリ追加",
      themeLabel: "ダークモード切替",
      languageLabel: "言語",
    },
    footer: {
      tagline: "厳選・調整・実機検証済みのFlatpakカタログ · デュアルGPG署名",
    },
    home: {
      eyebrow: "OSTree Flatpak リポジトリ · デュアルGPG署名",
      titleLead: "厳選Linuxデスクトップアプリ、",
      titleAccent: "実機で検証済み。",
      subtitle:
        "厳格なサンドボックス、ネイティブWayland検証、ARM64ビルド、分かりやすいGold / Silver / Compatibleの信頼ティアを備えたFlatpakパッケージ。",
      addRepoCta: "Flatportリポジトリを追加",
      howTiersWork: "ティアの詳細",
      terminalSetup: "ターミナル設定",
      verifiedApps: "検証済みアプリ",
      searchPlaceholder: "アプリ名、開発元、App IDを検索...",
      all: "すべて",
      allCategories: "すべてのカテゴリ",
      supportsLocaleFilter: (langName) => `${langName}対応`,
      sortLabel: "並び替え",
      sortFeatured: "おすすめ順",
      sortRecentlyUpdated: "最近の更新順",
      sortMostInstalled: "インストール数順",
      sortMostStarred: "スター数順",
      sortAZ: "名前順 (A–Z)",
      recentlyUpdatedTitle: "最近のアップデート",
      recentlyUpdatedSubtitle: "Flatportの最新検証済みリリース",
      recentlyUpdatedAction: "更新順で表示",
      showing: (shown, total) => `${total}件中 ${shown}件を表示`,
      resetFilters: "フィルタをリセット",
      emptyTitle: "条件に一致するアプリがありません。",
      emptySubtitle: "検索語をクリアするかティアを変更してください。",
    },
    tiers: {
      gold: {label: "Gold", summary: "最も厳格なプライバシーサンドボックスで快適に動作します。"},
      silver: {label: "Silver", summary: "ネイティブ動作に加え、審査済みの特定権限を使用します。"},
      compatible: {label: "Compatible", summary: "互換モードで安定動作することを確認済みです。"},
      pending: {label: "審査中", summary: "パッケージ化済み。実機検証待ちです。"},
    },
    categories: {
      "Media & Audio": "メディア・オーディオ",
      "Design & Photo": "デザイン・写真",
      "Developer Tools": "開発ツール",
      Productivity: "仕事効率化",
      "Internet & Mail": "インターネット・メール",
      Communication: "コミュニケーション",
      Utilities: "ユーティリティ",
      "Reading & Notes": "読書・ノート",
      "Desktop Apps": "デスクトップ",
    },
    disclosures: {
      "secret-service-keyring": "システムのキーリングにログイン情報を保存します",
      "documents-folder-access": "ドキュメントフォルダへアクセスします",
      "pictures-folder-access": "ピクチャフォルダへアクセスします",
      "videos-folder-access": "ビデオフォルダへアクセスします",
      "music-folder-access": "ミュージックフォルダへアクセスします",
      "media-folders-access": "メディアフォルダ（ドキュメント・画像・動画・音楽）へアクセスします",
      "direct-camera-v4l2": "Webカメラへ直接アクセスします（Cameraポータル対応まで）",
      "usb-license-dongle": "ハードウェアライセンスドングル用のUSBアクセス",
      "xwayland-required": "X11互換モードで動作します（Waylandネイティブ未対応）",
      "proprietary-extra-data": "インストール時に公式バイナリを取得しSHA-256を検証します",
      "gpu-hardware-access": "描画・計算高速化のためのGPUハードウェア直接アクセス",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "システムキーリング",
        reason: "ログインセッションやトークンを平文ではなくデスクトップの暗号化キーリングに安全に保存します。",
      },
      "documents-folder-access": {
        title: "ドキュメントフォルダ",
        reason: "ドキュメントフォルダ内のプロジェクトを直接開いて保存・整理するために必要です。",
      },
      "pictures-folder-access": {
        title: "ピクチャフォルダ",
        reason: "ピクチャフォルダの画像を直接閲覧・読み込み・書き出しするために必要です。",
      },
      "videos-folder-access": {
        title: "ビデオフォルダ",
        reason: "ビデオフォルダ内の動画ファイルを直接開いたり書き出したりするために必要です。",
      },
      "music-folder-access": {
        title: "ミュージックフォルダ",
        reason: "ミュージックフォルダ内のローカル音楽ライブラリを読み込んで再生するために必要です。",
      },
      "media-folders-access": {
        title: "メディアフォルダ",
        reason: "ドキュメント・画像・動画・音楽の各フォルダから素材を読み込み、書き出すために必要です。",
      },
      "direct-camera-v4l2": {
        title: "Webカメラアクセス",
        reason: "アプリが標準カメラポータルに対応するまで、ビデオ通話や撮影のためにカメラへ直接接続します。",
      },
      "usb-license-dongle": {
        title: "USBライセンスドングル",
        reason: "USB接続された物理ライセンスキーを認識してプロ機能を有効にするために必要です。",
      },
      "xwayland-required": {
        title: "互換表示モード",
        reason: "アプリがネイティブWaylandに未対応のため、X11互換レイヤー経由で画面を表示します。",
      },
      "proprietary-extra-data": {
        title: "公式バイナリ検証取得",
        reason: "ライセンス条件に従い、インストール時に公式パッケージを取得してSHA-256ハッシュを検証します。",
      },
      "gpu-hardware-access": {
        title: "GPUハードウェアアクセス",
        reason: "描画やエンコード、ローカル演算を高速化するためにグラフィックカードへ直接アクセスします。",
      },
    },
    copy: {copy: "コピー", copied: "コピー済み"},
    search: {
      trigger: "検索…",
      triggerLabel: "アプリとパブリッシャーを検索",
      placeholder: "アプリ名、パブリッシャー、カテゴリ、App IDを検索…",
      appsHeading: "アプリ",
      featuredAppsHeading: "おすすめアプリ",
      publishersHeading: "パブリッシャー",
      emptyTitle: "一致するアプリやパブリッシャーがありません",
      emptySubtitle: "別の名前・カテゴリ・App IDでお試しください。",
      navigateHint: "移動",
      openHint: "開く",
      closeHint: "閉じる",
      clearSearch: "検索をクリア",
      resultsCount: (count) => `${count}件の結果`,
    },
    badge: {
      embedButton: "バッジを埋め込む",
      dialogTitle: "Get it on Flatport バッジ",
      dialogSubtitle: (name) =>
        `${name} の README や公式サイトに公式 Flatport バッジを追加できます。`,
      previewLabel: "プレビュー",
      lightSurface: "ライト背景",
      darkSurface: "ダーク背景",
      markdownLabel: "Markdown（GitHub README）",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "カタログへ戻る",
      by: "開発:",
      installApp: "インストール",
      installViaTerminal: "ターミナルでインストール",
      moreInstallOptions: "その他のインストール方法",
      copyInstallCommand: "インストールコマンドをコピー",
      copyRunCommand: "起動コマンドをコピー",
      copyAppId: "App IDをコピー",
      terminalInstructions: "ターミナルでの導入手順…",
      copiedInstallCommand: "インストールコマンドをコピーしました",
      copiedRunCommand: "起動コマンドをコピーしました",
      copiedAppId: "App IDをコピーしました",
      userInstallToggleLabel: "現在のユーザーのみ (--user)",
      userInstallToggleHint: "管理者権限なしで自分のアカウントにのみインストールします。",
      firstTimeRemoteDrawer: "初めてですか？Flatportリポジトリを追加",
      terminalDialogTitle: (name) => `${name} をターミナルでインストール`,
      terminalDialogSubtitle:
        "ターミナルで以下のコマンドを実行すると、Flatportリポジトリから直接インストールできます。",
      terminalDialogRemoteNote: "Flatportリポジトリをまだ追加していませんか？",
      whyFlatportTitle: "Flatportビルドの特長",
      developerApproved: "開発者公認",
      developerApprovedTrust: "公式開発者によって承認済み",
      viewApprovalProof: "確認リンクを見る",
      installLabel: "Flatpakでインストール（Flatportリポジトリ追加後）",
      addRepoBtn: "Flatportを追加",
      setupGuideBtn: "導入ガイド",
      about: (name) => `${name} について`,
      releaseNotes: "リリースノート",
      showOlderReleases: (n) => `過去のリリース ${n} 件を表示`,
      hideOlderReleases: "過去のリリースを非表示",
      trustTitle: "信頼性と検証",
      hardwareTested: "Flatportで実機テスト済み",
      nativeWayland: "ネイティブWayland表示に対応",
      x11Compat: "X11互換モードで動作",
      strictSandbox: "最厳格サンドボックス（追加ホスト権限なし）",
      disclosedSandbox: "以下の審査済み権限のみを許可",
      worksOffline: "オフライン動作",
      worksOfflineTrust: "オフライン動作 — サンドボックスにネットワーク権限なし",
      provenanceTrust: {
        source: "公開ソースコードから透明なCIでビルド",
        repackaged: "公式アップストリーム版をFlatportが再パッケージ・署名",
        "extra-data": "インストール時に公式バイナリを取得しSHA-256検証",
      },
      reviewedPermissions: "審査済みの権限と補足",
      learnTiers: "Gold / Silver / Compatible ティアの詳細 →",
      packageDetails: "パッケージ詳細",
      appId: "App ID",
      packaging: "配布方式",
      packagingVendor: "公式バイナリ検証取得",
      packagingHosted: "Flatportホスト",
      provenance: "ビルド元",
      provenanceLabel: {
        source: "ソースからビルド",
        repackaged: "公式版の再パッケージ",
        "extra-data": "公式バイナリ (SHA-256)",
      },
      autoUpdaters: "内蔵アップデータ",
      autoUpdatersValue: "無効 · Flatpak経由で更新",
      architectures: "対応アーキテクチャ",
      runtime: "ランタイム",
      languages: "対応言語",
      languageCount: (count) => `${count} 言語`,
      englishOnly: "英語のみ",
      viewLanguages: "対応言語一覧を見る",
      supportsCurrentLanguage: (langName) => `${langName}対応`,
      languagesModalTitle: (name) => `${name} の対応言語`,
      languagesModalSubtitle: (count) =>
        `このパッケージに含まれる検証済みUI翻訳（${count}言語）。`,
      license: "ライセンス",
      proprietary: "プロプライエタリ",
      viewLicense: "ライセンスを表示",
      licenseModalTitle: (name) => `${name} ライセンス`,
      proprietaryNotice:
        "このアプリは開発元の公式ライセンスおよび利用規約に基づいて提供されるプロプライエタリソフトウェアです。ソースコードはオープンソースとして公開されていません。",
      openVendorTerms: "公式ライセンス・利用規約を開く",
      spdxReference: "SPDX公式ライセンス全文を見る",
      close: "閉じる",
      projectWebsite: "公式サイト",
      reportIssue: "問題を報告",
      viewManifest: "GitHubでマニフェストを見る",
      reportPackagingIssue: "パッケージの問題を報告",
      buildProvenanceCi: "ビルド来歴とCI実行履歴",
      installs30dChip: (formatted) => `${formatted} インストール / 30日`,
      installsLast30Days: (count) => `過去30日間に ${count.toLocaleString()} 件インストール`,
      retina: "Retina",
      zoom: "拡大",
      moreBy: (name) => `${name} のその他のアプリ`,
      viewAllBy: "パブリッシャーページを見る →",
      similarApps: "類似アプリ",
      browseCatalog: "すべてのカタログを見る →",
    },
    publishersPage: {
      title: "パブリッシャー",
      lead: "Flatportでアプリを公開している独立開発者、オープンソースチーム、企業の一覧です。",
      appCount: (count) => `${count}本のアプリ`,
      backToPublishers: "すべてのパブリッシャー",
      appsBy: (name) => `${name} のアプリ`,
      website: "公式サイト",
      installAllButton: (count) => `${count}本すべてインストール`,
      installAllDialogTitle: (count, name) => `${name} の全${count}アプリをインストール`,
      installAllDialogSubtitle: (count, name) =>
        `ターミナルで以下のコマンドを実行すると、${name} の全${count}アプリをFlatportからまとめてインストールできます。`,
      installAllCommandLabel: (count) => `インストールコマンド（${count}本）`,
    },
    tiersPage: {
      title: "検証ティア",
      lead: "FlatportのすべてのアプリはLinux実機で動作検証され、動作の滑らかさと要求権限が一目で分かるティアが付与されます。",
      currentlyCount: (count, tier) => `現在 ${count} 本が ${tier}`,
      goldIntro: "最も厳格なプライバシーサンドボックスで快適に動作します。",
      goldBody: "GoldアプリはネイティブWaylandと高精細HiDPIに対応し、追加のフォルダ・キーリング・デバイス権限を必要としません。",
      goldBullets: [
        "ネイティブWayland実機環境で動作検証済み。",
        "厳格なサンドボックス：承認したファイル選択ダイアログ経由のみアクセス。",
        "内蔵アップデータを無効化し、Flatpakで安全に自動更新。",
      ],
      silverIntro: "ネイティブ動作に加え、審査済みの特定権限を使用します。",
      silverBody: "SilverアプリはGoldと同様にネイティブ動作しつつ、キーリングや特定フォルダ、カメラなど限定的な権限を明示的に使用します。",
      silverBullets: [
        "ネイティブWayland実機環境で動作検証済み。",
        "すべての追加権限をFlatportが審査し、分かりやすく明記。",
        "より厳格なポータル対応が進み次第、自動的にGoldへ昇格。",
      ],
      compatIntro: "互換モードで安定動作することを確認済みです。",
      compatBody: "CompatibleアプリはXWayland等の互換レイヤーや専用ハードウェアアクセスを使用します。",
      compatBullets: [
        "Flatpakでのクリーンな導入と起動を確認済み。",
        "小数倍率スケーリング等でネイティブアプリと一部挙動が異なる場合があります。",
      ],
      baselineEyebrow: "全アプリ共通の基準",
      baselineHeading: "すべてのティアに組み込まれた安全基準",
      baselineSubtitle: "Gold・Silver・Compatibleのいずれを付与する前にも、すべてのアプリが自動検査を通過しています。",
      baselineItems: [
        {
          title: "標準でサンドボックス隔離",
          desc: "アプリはコンテナ内に隔離され、ホスト側コマンドの実行やホームフォルダ全体の閲覧はできません。",
        },
        {
          title: "暗号署名による完全検証",
          desc: "すべてのリリースと更新はデュアル鍵で署名・ハッシュ検証され、未検証のスタブ導入は行いません。",
        },
        {
          title: "統一された安全な更新",
          desc: "内蔵アップデータを無効化し、Flatpakで一貫して安全に最新状態を維持します。",
        },
        {
          title: "Linux実機での検証記録",
          desc: "すべてのティアは実機デスクトップでの検証記録に基づいて付与されます。",
        },
      ],
      browseAll: (count) => `全 ${count} 本のアプリを見る`,
    },
    setupPage: {
      title: "Flatportをインストール",
      lead: (count) =>
        `Flatportは標準の署名付きFlatpak OSTreeリポジトリです。一度追加するだけで、Flathubと併用して${count}本の検証済みアプリを導入・更新できます。`,
      step1Title: "Flatportリポジトリを追加",
      step1BodyPrefix: "ターミナルで以下のコマンドを実行するか、",
      step1BodySuffix: " をダウンロードしてソフトウェアセンターで開いてください。",
      step1CmdLabel: "リモートリポジトリを追加",
      downloadManifest: "repo.flatpakrepo をダウンロード",
      step2Title: "アプリの導入と更新",
      step2Body: "App IDを指定してインストールすれば、通常のFlatpak更新で署名済み差分アップデートが届きます。",
      step2ExampleLabel: "例：Helium Browserをインストール",
      step2UpdateLabel: "すべてのアプリを更新",
      endpointsTitle: "エンドポイントとデュアルGPG署名",
      endpointsBodyPrefix: "Flatportの全コミット・AppStream・OSTreeサマリは2つの独立したRSA-4096鍵で署名されています。両公開鍵は以下に同梱されています：",
      endpointsBodySuffix: "",
      ostreeRemote: "OSTreeリモート:",
      repoManifest: "リポジトリ定義:",
      catalogJson: "カタログJSON:",
      signingKey1: "署名鍵 1:",
      signingKey2: "署名鍵 2:",
      r2Footer: "Cloudflare R2経由で不変OSTreeオブジェクトと静的デルタをグローバル配信。",
    },
  },
  "zh-Hans": {
    nav: {
      catalog: "应用目录",
      publishers: "发布者",
      tiers: "认证等级",
      setup: "安装 Flatport",
      addRepo: "添加软件源",
      themeLabel: "切换深色模式",
      languageLabel: "语言",
    },
    footer: {
      tagline: "精选、优化并经真实硬件验证的 Flatpak 应用目录 · 双密钥 GPG 签名",
    },
    home: {
      eyebrow: "OSTree Flatpak 软件源 · 双密钥 GPG 签名",
      titleLead: "精选 Linux 桌面应用，",
      titleAccent: "真实硬件验证。",
      subtitle:
        "真正的 Flatpak 打包，采用严格沙盒、原生 Wayland 实测、ARM64 构建，以及透明的金牌、银牌与兼容认证等级。",
      addRepoCta: "添加 Flatport 软件源",
      howTiersWork: "了解认证等级",
      terminalSetup: "终端安装",
      verifiedApps: "款已验证应用",
      searchPlaceholder: "搜索应用名称、开发者或 App ID...",
      all: "全部",
      allCategories: "全部分类",
      supportsLocaleFilter: (langName) => `支持${langName}`,
      sortLabel: "排序方式",
      sortFeatured: "精选推荐",
      sortRecentlyUpdated: "最近更新",
      sortMostInstalled: "最多安装",
      sortMostStarred: "最多星标",
      sortAZ: "名称 (A–Z)",
      recentlyUpdatedTitle: "最近更新",
      recentlyUpdatedSubtitle: "Flatport 最新验证发布",
      recentlyUpdatedAction: "按更新时间排序",
      showing: (shown, total) => `显示 ${shown} / ${total} 款应用`,
      resetFilters: "重置筛选",
      emptyTitle: "没有符合条件的应用。",
      emptySubtitle: "请尝试清除搜索词或切换认证等级。",
    },
    tiers: {
      gold: {label: "金牌", summary: "开箱即用，采用最严格的隐私沙盒。"},
      silver: {label: "银牌", summary: "原生流畅运行，仅申请经审核的特定系统权限。"},
      compatible: {label: "兼容", summary: "经测试可在兼容模式下稳定运行。"},
      pending: {label: "待验证", summary: "已完成打包，等待真机验证。"},
    },
    categories: {
      "Media & Audio": "影音媒体",
      "Design & Photo": "设计与图像",
      "Developer Tools": "开发工具",
      Productivity: "效率办公",
      "Internet & Mail": "网络与邮件",
      Communication: "即时通讯",
      Utilities: "实用工具",
      "Reading & Notes": "阅读与笔记",
      "Desktop Apps": "桌面应用",
    },
    disclosures: {
      "secret-service-keyring": "在系统钥匙串中保存登录凭据",
      "documents-folder-access": "可访问你的文档文件夹",
      "pictures-folder-access": "可访问你的图片文件夹",
      "videos-folder-access": "可访问你的视频文件夹",
      "music-folder-access": "可访问你的音乐文件夹",
      "media-folders-access": "可访问你的媒体文件夹（文档、图片、视频、音乐）",
      "direct-camera-v4l2": "直接访问摄像头（待上游支持 Camera Portal 后收紧）",
      "usb-license-dongle": "访问 USB 硬件加密狗",
      "xwayland-required": "通过 X11 兼容模式运行（上游暂不支持原生 Wayland）",
      "proprietary-extra-data": "安装时下载官方发行包并校验 SHA-256 哈希",
      "gpu-hardware-access": "直接访问 GPU 硬件用于图形加速或本地计算",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "系统钥匙串",
        reason: "将登录会话与令牌加密保存在桌面钥匙串中，而非以明文存储。",
      },
      "documents-folder-access": {
        title: "文档文件夹",
        reason: "用于直接在“文档”文件夹中打开、保存和整理你的项目文件。",
      },
      "pictures-folder-access": {
        title: "图片文件夹",
        reason: "用于直接从“图片”文件夹浏览、导入和导出图像。",
      },
      "videos-folder-access": {
        title: "视频文件夹",
        reason: "用于直接在“视频”文件夹中打开和导出视频文件。",
      },
      "music-folder-access": {
        title: "音乐文件夹",
        reason: "用于扫描和播放你保存在“音乐”文件夹中的本地音频库。",
      },
      "media-folders-access": {
        title: "媒体文件夹",
        reason: "用于在文档、图片、视频和音乐文件夹之间导入和保存素材。",
      },
      "direct-camera-v4l2": {
        title: "摄像头访问",
        reason: "在上游支持标准桌面摄像头 Portal 前，用于视频通话和画面采集。",
      },
      "usb-license-dongle": {
        title: "USB 硬件许可狗",
        reason: "用于检测通过 USB 连接的物理硬件许可密钥以解锁专业功能。",
      },
      "xwayland-required": {
        title: "兼容显示模式",
        reason: "因上游暂未支持原生 Wayland，通过 X11 兼容模式显示应用窗口。",
      },
      "proprietary-extra-data": {
        title: "官方校验下载",
        reason: "为遵循许可协议，在安装时拉取官方发行包并校验其 SHA-256 哈希。",
      },
      "gpu-hardware-access": {
        title: "GPU 硬件访问",
        reason: "直接调用显卡进行硬件加速渲染、视频编解码或本地计算。",
      },
    },
    copy: {copy: "复制", copied: "已复制"},
    search: {
      trigger: "搜索…",
      triggerLabel: "搜索应用与发布者",
      placeholder: "搜索应用、发布者、分类或 App ID…",
      appsHeading: "应用",
      featuredAppsHeading: "精选应用",
      publishersHeading: "发布者",
      emptyTitle: "未找到匹配的应用或发布者",
      emptySubtitle: "请尝试其他名称、分类或 App ID。",
      navigateHint: "选择",
      openHint: "打开",
      closeHint: "关闭",
      clearSearch: "清除搜索",
      resultsCount: (count) => `共 ${count} 条结果`,
    },
    badge: {
      embedButton: "嵌入徽章",
      dialogTitle: "Get it on Flatport 徽章",
      dialogSubtitle: (name) =>
        `将官方 Flatport 徽章添加到 ${name} 的 README 或官方网站。`,
      previewLabel: "预览",
      lightSurface: "浅色背景",
      darkSurface: "深色背景",
      markdownLabel: "Markdown（GitHub README）",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "返回应用目录",
      by: "开发者：",
      installApp: "安装",
      installViaTerminal: "通过终端安装",
      moreInstallOptions: "更多安装选项",
      copyInstallCommand: "复制安装命令",
      copyRunCommand: "复制运行命令",
      copyAppId: "复制 App ID",
      terminalInstructions: "终端安装说明…",
      copiedInstallCommand: "已复制安装命令",
      copiedRunCommand: "已复制运行命令",
      copiedAppId: "已复制 App ID",
      userInstallToggleLabel: "仅当前用户 (--user)",
      userInstallToggleHint: "仅为当前账户安装，无需管理员权限。",
      firstTimeRemoteDrawer: "首次使用？添加 Flatport 软件源",
      terminalDialogTitle: (name) => `通过终端安装 ${name}`,
      terminalDialogSubtitle:
        "在终端中运行以下命令即可直接从 Flatport 软件源安装。",
      terminalDialogRemoteNote: "尚未添加 Flatport 软件源？",
      whyFlatportTitle: "为什么选择 Flatport 构建",
      developerApproved: "开发者认可",
      developerApprovedTrust: "已获上游开发者认可",
      viewApprovalProof: "查看认证证明",
      installLabel: "通过 Flatpak 安装（添加 Flatport 软件源后）",
      addRepoBtn: "添加 Flatport 源",
      setupGuideBtn: "安装指南",
      about: (name) => `关于 ${name}`,
      releaseNotes: "更新日志",
      showOlderReleases: (n) => `显示 ${n} 个历史版本`,
      hideOlderReleases: "收起历史版本",
      trustTitle: "信任与验证",
      hardwareTested: "已通过 Flatport 真机测试",
      nativeWayland: "原生桌面显示支持（Wayland）",
      x11Compat: "通过 X11 兼容模式运行",
      strictSandbox: "最严格隐私沙盒（无额外宿主机权限）",
      disclosedSandbox: "已审核沙盒，仅含下方列明权限",
      worksOffline: "支持离线",
      worksOfflineTrust: "支持离线 — 沙盒未授予任何网络访问权限",
      provenanceTrust: {
        source: "在透明 CI 中由公开源代码构建",
        repackaged: "官方上游发行版由 Flatport 重新打包并签名",
        "extra-data": "安装时下载官方发行包并进行 SHA-256 校验",
      },
      reviewedPermissions: "已审核权限与说明",
      learnTiers: "了解金牌、银牌与兼容等级如何划分 →",
      packageDetails: "软件包信息",
      appId: "应用 ID",
      packaging: "分发方式",
      packagingVendor: "官方校验下载",
      packagingHosted: "Flatport 托管",
      provenance: "构建来源",
      provenanceLabel: {
        source: "源码构建",
        repackaged: "上游重打包",
        "extra-data": "官方发行包 (SHA-256)",
      },
      autoUpdaters: "内置更新器",
      autoUpdatersValue: "已禁用 · 通过 Flatpak 更新",
      architectures: "支持架构",
      runtime: "运行环境",
      languages: "支持语言",
      languageCount: (count) => `${count} 种语言`,
      englishOnly: "仅英文",
      viewLanguages: "查看支持的语言",
      supportsCurrentLanguage: (langName) => `支持${langName}`,
      languagesModalTitle: (name) => `${name} 支持的语言`,
      languagesModalSubtitle: (count) =>
        `此软件包内置的已验证界面翻译（共 ${count} 种语言）。`,
      license: "开源协议",
      proprietary: "专有软件",
      viewLicense: "查看许可证",
      licenseModalTitle: (name) => `${name} 许可证`,
      proprietaryNotice:
        "此应用为专有软件，遵循开发商的官方许可协议与服务条款分发，源代码未以开源协议开放修改或再分发。",
      openVendorTerms: "查看官方许可协议与条款",
      spdxReference: "查看完整 SPDX 许可证文本",
      close: "关闭",
      projectWebsite: "项目官网",
      reportIssue: "反馈问题",
      viewManifest: "在 GitHub 查看清单",
      reportPackagingIssue: "报告打包问题",
      buildProvenanceCi: "构建来源与 CI 记录",
      installs30dChip: (formatted) => `${formatted} 次安装 / 30天`,
      installsLast30Days: (count) => `近 30 天安装 ${count.toLocaleString()} 次`,
      retina: "高清",
      zoom: "查看大图",
      moreBy: (name) => `${name} 的更多应用`,
      viewAllBy: "查看发布者主页 →",
      similarApps: "类似应用",
      browseCatalog: "浏览完整目录 →",
    },
    publishersPage: {
      title: "发布者",
      lead: "浏览 Flatport 上所有应用背后的独立开发者、开源团队与软件厂商。",
      appCount: (count) => `${count} 款应用`,
      backToPublishers: "所有发布者",
      appsBy: (name) => `${name} 发布的应用`,
      website: "发布者官网",
      installAllButton: (count) => `全部安装 (${count})`,
      installAllDialogTitle: (count, name) => `安装 ${name} 的全部 ${count} 款应用`,
      installAllDialogSubtitle: (count, name) =>
        `在终端中运行以下单条命令，即可从 Flatport 一次性安装 ${name} 的全部 ${count} 款应用。`,
      installAllCommandLabel: (count) => `安装命令（共 ${count} 款应用）`,
    },
    tiersPage: {
      title: "认证等级",
      lead: "Flatport 上的每款应用都经过真实 Linux 硬件验证，并赋予清晰的等级标识，让你一眼了解其运行表现与权限需求。",
      currentlyCount: (count, tier) => `当前 ${count} 款${tier}应用`,
      goldIntro: "开箱即用，采用最严格的隐私沙盒。",
      goldBody: "金牌应用在现代 Linux 桌面上原生运行，支持清晰的高分屏缩放，且无需额外目录、钥匙串或设备权限。",
      goldBullets: [
        "已在原生 Wayland 真机环境验证。",
        "严格沙盒：仅通过你确认的系统文件选择器访问文件。",
        "禁用内置更新器，通过 Flatpak 安全自动更新。",
      ],
      silverIntro: "原生流畅运行，仅申请经审核的特定系统权限。",
      silverBody: "银牌应用同样原生运行，但需申请一项或多项经审核的窄范围权限，如系统钥匙串、文档目录或直接访问摄像头。",
      silverBullets: [
        "已在原生 Wayland 真机环境验证。",
        "每项额外权限均经 Flatport 审核并用通俗语言说明。",
        "一旦上游支持更严格的 Portal，将自动升级为金牌。",
      ],
      compatIntro: "经测试可在兼容模式下稳定运行。",
      compatBody: "兼容应用依赖 XWayland 兼容层或专用硬件访问（因上游暂未提供原生 Wayland 支持）。",
      compatBullets: [
        "已验证可通过 Flatpak 正常安装与启动。",
        "分数缩放或剪贴板行为可能与原生应用略有差异。",
      ],
      baselineEyebrow: "每款应用标配",
      baselineHeading: "覆盖所有等级的基础安全标准",
      baselineSubtitle: "在获得金牌、银牌或兼容徽章前，每款应用都必须通过我们的自动化安全与打包检查。",
      baselineItems: [
        {
          title: "默认沙盒隔离",
          desc: "应用严格运行在容器内，无法执行宿主机命令，也无法静默浏览你的主目录。",
        },
        {
          title: "加密签名校验",
          desc: "每次发布与更新均采用双密钥签名并校验哈希，拒绝未经验证的占位安装器。",
        },
        {
          title: "统一干净的更新",
          desc: "禁用各应用内置更新器，所有软件均通过 Flatpak 统一安全更新。",
        },
        {
          title: "真实硬件验证",
          desc: "每个认证徽章均基于真实 Linux 桌面上的启动与运行记录。",
        },
      ],
      browseAll: (count) => `浏览全部 ${count} 款应用`,
    },
    setupPage: {
      title: "安装 Flatport",
      lead: (count) =>
        `Flatport 是标准的签名 Flatpak OSTree 软件源。只需添加一次，即可与 Flathub 并行安装和更新全部 ${count} 款已验证应用。`,
      step1Title: "添加 Flatport 软件源",
      step1BodyPrefix: "在终端运行以下命令，或下载 ",
      step1BodySuffix: " 清单并用软件中心打开。",
      step1CmdLabel: "添加远程软件源",
      downloadManifest: "下载 repo.flatpakrepo",
      step2Title: "安装并保持应用最新",
      step2Body: "通过应用 ID 安装任意应用，之后即可随常规 Flatpak 更新自动获取签名的增量更新。",
      step2ExampleLabel: "示例：安装 Helium 浏览器",
      step2UpdateLabel: "更新所有已安装应用",
      endpointsTitle: "仓库地址与双密钥 GPG 签名",
      endpointsBodyPrefix: "Flatport 上的所有提交、AppStream 目录和 OSTree 摘要均使用两枚独立 RSA-4096 密钥签名，支持零停机轮换。两枚公钥已内嵌于 ",
      endpointsBodySuffix: " 中。",
      ostreeRemote: "OSTree 地址：",
      repoManifest: "软件源清单：",
      catalogJson: "目录 JSON：",
      signingKey1: "签名密钥 1：",
      signingKey2: "签名密钥 2：",
      r2Footer: "通过 Cloudflare R2 全球分发不可变 OSTree 对象与静态增量包。",
    },
  },
};

const STORAGE_KEY = "flatport-locale";

function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const raw of candidates) {
    if (!raw) continue;
    const tag = raw.toLowerCase();
    if (tag.startsWith("zh")) return "zh-Hans";
    if (tag.startsWith("fr")) return "fr";
    if (tag.startsWith("de")) return "de";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("ja")) return "ja";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Messages;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => {},
  t: MESSAGES.en,
});

export const LocaleProvider: FC<{children: ReactNode}> = ({children}) => {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved && SUPPORTED_LOCALES.includes(saved)) {
        setLocaleState(saved);
        return;
      }
    } catch {
      // ignore storage errors
    }
    setLocaleState(detectBrowserLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <LocaleContext.Provider value={{locale, setLocale, t: MESSAGES[locale]}}>
      {children}
    </LocaleContext.Provider>
  );
};

export function useLocale() {
  return useContext(LocaleContext);
}
