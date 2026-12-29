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
    includesAppsChip: (count: number) => string;
    includedAppsTitle: string;
    includedAppsSubtitle: (name: string, count: number) => string;
    bundleCountBadge: (count: number) => string;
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
  };
}

const MESSAGES: Record<Locale, Messages> = {
  en: {
    nav: {
      catalog: "Catalog",
      publishers: "Publishers",
      tiers: "Tiers",
      setup: "Setup",
      addRepo: "Add Repo",
      themeLabel: "Toggle dark mode",
      languageLabel: "Language",
    },
    footer: {
      tagline: "Curated, patched, and hardware-verified Flatpak catalog · Dual-key GPG signed",
    },
    home: {
      eyebrow: "Flatpak Repository · Dual-Key GPG",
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
      openVendorTerms: "Official license & terms",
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
      includesAppsChip: (count) => (count === 1 ? "Includes 1 app" : `Includes ${count} apps`),
      includedAppsTitle: "Included in this package",
      includedAppsSubtitle: (name, count) =>
        count === 1
          ? `Installing ${name} adds this app to your launcher.`
          : `Installing ${name} adds these ${count} apps to your launcher.`,
      bundleCountBadge: (count) => (count === 1 ? "1 app" : `${count} apps`),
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
    },
  },
  fr: {
    nav: {
      catalog: "Catalogue",
      publishers: "Éditeurs",
      tiers: "Niveaux",
      setup: "Installation",
      addRepo: "Ajouter le dépôt",
      themeLabel: "Changer de thème",
      languageLabel: "Langue",
    },
    footer: {
      tagline: "Apps Linux triées sur le volet et testées sur de vraies machines · Double signature GPG",
    },
    home: {
      eyebrow: "Dépôt Flatpak · Double signature GPG",
      titleLead: "Des apps Linux triées sur le volet,",
      titleAccent: "testées sur de vraies machines.",
      subtitle:
        "De vrais Flatpaks bien isolés, natifs sous Wayland, prêts pour ARM64 et classés en trois niveaux : Or, Argent et Compatible.",
      addRepoCta: "Ajouter le dépôt Flatport",
      howTiersWork: "Découvrir les niveaux",
      terminalSetup: "Installer via le terminal",
      verifiedApps: "apps vérifiées",
      searchPlaceholder: "Rechercher une app, un éditeur ou un App ID…",
      all: "Toutes",
      allCategories: "Toutes les catégories",
      supportsLocaleFilter: (langName) => `En ${langName}`,
      sortLabel: "Trier les apps",
      sortFeatured: "À la une",
      sortRecentlyUpdated: "Mises à jour récentes",
      sortMostInstalled: "Les plus installées",
      sortMostStarred: "Plus d'étoiles",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Mises à jour récentes",
      recentlyUpdatedSubtitle: "Dernières versions vérifiées sur Flatport",
      recentlyUpdatedAction: "Voir les plus récentes",
      showing: (shown, total) => `${shown} sur ${total} apps`,
      resetFilters: "Réinitialiser",
      emptyTitle: "Aucune app ne correspond à ces filtres.",
      emptySubtitle: "Essayez une autre recherche ou changez de niveau.",
    },
    tiers: {
      gold: {label: "Or", summary: "Prête à l'emploi, avec notre niveau d'isolation le plus strict."},
      silver: {label: "Argent", summary: "Native et fluide, avec quelques accès système vérifiés."},
      compatible: {label: "Compatible", summary: "Testée et fiable en mode de compatibilité."},
      pending: {label: "En attente", summary: "Empaquetée ; en attente de test sur machine."},
    },
    categories: {
      "Media & Audio": "Audio et vidéo",
      "Design & Photo": "Design et photo",
      "Developer Tools": "Développement",
      Productivity: "Productivité",
      "Internet & Mail": "Internet et mail",
      Communication: "Communication",
      Utilities: "Utilitaires",
      "Reading & Notes": "Lecture et notes",
      "Desktop Apps": "Applications",
    },
    disclosures: {
      "secret-service-keyring": "Enregistre vos identifiants dans le trousseau système",
      "documents-folder-access": "Accède à votre dossier Documents",
      "pictures-folder-access": "Accède à votre dossier Images",
      "videos-folder-access": "Accède à votre dossier Vidéos",
      "music-folder-access": "Accède à votre dossier Musique",
      "media-folders-access": "Accède à vos dossiers multimédias (Documents, Images, Vidéos, Musique)",
      "direct-camera-v4l2": "Accès direct à la webcam (en attendant le portail Caméra)",
      "usb-license-dongle": "Accès USB pour les clés de licence matérielles",
      "xwayland-required": "Tourne via la compatibilité X11 (Wayland natif pas encore pris en charge)",
      "proprietary-extra-data": "Télécharge le binaire officiel à l'installation avec contrôle SHA-256",
      "gpu-hardware-access": "Accès direct au GPU pour l'accélération graphique ou le calcul",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "Trousseau système",
        reason: "Stocke vos sessions et jetons chiffrés dans le trousseau du bureau plutôt qu'en clair.",
      },
      "documents-folder-access": {
        title: "Dossier Documents",
        reason: "Permet d'ouvrir, d'enregistrer et d'organiser vos projets directement dans Documents.",
      },
      "pictures-folder-access": {
        title: "Dossier Images",
        reason: "Permet de parcourir, importer et exporter vos images directement depuis Images.",
      },
      "videos-folder-access": {
        title: "Dossier Vidéos",
        reason: "Permet d'ouvrir et d'exporter des vidéos directement dans votre dossier Vidéos.",
      },
      "music-folder-access": {
        title: "Dossier Musique",
        reason: "Permet d'indexer et de lire votre bibliothèque audio locale dans Musique.",
      },
      "media-folders-access": {
        title: "Dossiers multimédias",
        reason: "Permet d'importer et d'enregistrer vos fichiers dans Documents, Images, Vidéos et Musique.",
      },
      "direct-camera-v4l2": {
        title: "Accès webcam",
        reason: "Nécessaire pour la visioconférence et la capture en attendant le portail Caméra standard.",
      },
      "usb-license-dongle": {
        title: "Clé de licence USB",
        reason: "Détecte votre clé matérielle branchée en USB pour activer les fonctions pro.",
      },
      "xwayland-required": {
        title: "Affichage compatible X11",
        reason: "Affiche l'app via XWayland car Wayland natif n'est pas encore pris en charge par l'éditeur.",
      },
      "proprietary-extra-data": {
        title: "Téléchargement officiel vérifié",
        reason: "Récupère le paquet officiel de l'éditeur à l'installation et contrôle son empreinte SHA-256.",
      },
      "gpu-hardware-access": {
        title: "Accès matériel GPU",
        reason: "Sollicite directement votre carte graphique pour le rendu, l'encodage ou le calcul local.",
      },
    },
    copy: {copy: "Copier", copied: "Copié"},
    search: {
      trigger: "Rechercher…",
      triggerLabel: "Rechercher des apps et éditeurs",
      placeholder: "Rechercher une app, un éditeur, une catégorie ou un App ID…",
      appsHeading: "Apps",
      featuredAppsHeading: "Apps à la une",
      publishersHeading: "Éditeurs",
      emptyTitle: "Aucun résultat",
      emptySubtitle: "Essayez un autre nom, une catégorie ou un App ID.",
      navigateHint: "Naviguer",
      openHint: "Ouvrir",
      closeHint: "Fermer",
      clearSearch: "Effacer",
      resultsCount: (count) => (count === 1 ? "1 résultat" : `${count} résultats`),
    },
    badge: {
      embedButton: "Intégrer le badge",
      dialogTitle: "Badge Get it on Flatport",
      dialogSubtitle: (name) =>
        `Ajoutez le badge officiel Flatport au README ou au site de ${name}.`,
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
      terminalInstructions: "Installation en terminal…",
      copiedInstallCommand: "Commande d'installation copiée",
      copiedRunCommand: "Commande de lancement copiée",
      copiedAppId: "App ID copié",
      userInstallToggleLabel: "Mon compte uniquement (--user)",
      userInstallToggleHint: "Installe pour votre session sans droits administrateur.",
      firstTimeRemoteDrawer: "Première fois ? Ajouter le dépôt Flatport",
      terminalDialogTitle: (name) => `Installer ${name} via le terminal`,
      terminalDialogSubtitle:
        "Lancez cette commande dans votre terminal pour installer l'app directement depuis Flatport.",
      terminalDialogRemoteNote: "Vous n'avez pas encore ajouté le dépôt Flatport ?",
      whyFlatportTitle: "Pourquoi passer par Flatport",
      developerApproved: "Validée par l'éditeur",
      developerApprovedTrust: "Approuvée par l'éditeur officiel",
      viewApprovalProof: "Voir la preuve",
      installLabel: "Installer avec Flatpak (après avoir ajouté le dépôt Flatport)",
      addRepoBtn: "Ajouter Flatport",
      setupGuideBtn: "Guide d'installation",
      about: (name) => `À propos de ${name}`,
      releaseNotes: "Notes de version",
      showOlderReleases: (n) =>
        n === 1 ? "Afficher 1 version précédente" : `Afficher ${n} versions précédentes`,
      hideOlderReleases: "Masquer l'historique",
      trustTitle: "Confiance et sécurité",
      hardwareTested: "Testée sur vraie machine par Flatport",
      nativeWayland: "Native sous Wayland",
      x11Compat: "Mode compatible X11 (XWayland)",
      strictSandbox: "Isolation maximale, sans accès système supplémentaire",
      disclosedSandbox: "Isolation contrôlée avec les accès détaillés ci-dessous",
      worksOffline: "Hors ligne",
      worksOfflineTrust: "Fonctionne hors ligne — aucun accès réseau autorisé",
      provenanceTrust: {
        source: "Compilée depuis le code source public en CI ouverte",
        repackaged: "Release officielle empaquetée et signée par Flatport",
        "extra-data": "Télécharge le binaire officiel à l'installation avec contrôle SHA-256",
      },
      reviewedPermissions: "Accès système vérifiés",
      learnTiers: "Niveaux Or, Argent et Compatible →",
      packageDetails: "Détails du paquet",
      appId: "App ID",
      packaging: "Distribution",
      packagingVendor: "Téléchargement officiel vérifié",
      packagingHosted: "Hébergé sur Flatport",
      provenance: "Origine",
      provenanceLabel: {
        source: "Compilée des sources",
        repackaged: "Release officielle",
        "extra-data": "Binaire éditeur (SHA-256)",
      },
      architectures: "Architectures",
      runtime: "Runtime",
      languages: "Langues",
      languageCount: (count) => (count === 1 ? "1 langue" : `${count} langues`),
      englishOnly: "Anglais uniquement",
      viewLanguages: "Voir les langues disponibles",
      supportsCurrentLanguage: (langName) => `En ${langName}`,
      languagesModalTitle: (name) => `Langues de ${name}`,
      languagesModalSubtitle: (count) =>
        `Traductions d'interface vérifiées incluses dans ce paquet (${count}).`,
      license: "Licence",
      proprietary: "Propriétaire",
      viewLicense: "Voir la licence",
      licenseModalTitle: (name) => `Licence de ${name}`,
      proprietaryNotice:
        "Ce logiciel est propriétaire et distribué selon les conditions officielles de son éditeur. Son code source n'est pas librement modifiable ni redistribuable.",
      openVendorTerms: "Conditions officielles",
      spdxReference: "Lire le texte complet SPDX",
      close: "Fermer",
      projectWebsite: "Site officiel",
      reportIssue: "Signaler un bug",
      viewManifest: "Voir le manifeste sur GitHub",
      reportPackagingIssue: "Signaler un souci de paquet",
      buildProvenanceCi: "Builds et provenance CI",
      installs30dChip: (formatted) => `${formatted} installations / 30 j`,
      installsLast30Days: (count) => `${count.toLocaleString()} installations sur 30 jours`,
      retina: "Retina",
      zoom: "Agrandir",
      moreBy: (name) => `Autres apps de ${name}`,
      viewAllBy: "Voir l'éditeur →",
      similarApps: "Apps similaires",
      browseCatalog: "Voir tout le catalogue →",
      includesAppsChip: (count) => (count === 1 ? "Inclut 1 app" : `Inclut ${count} apps`),
      includedAppsTitle: "Inclus dans ce paquet",
      includedAppsSubtitle: (name, count) =>
        count === 1
          ? `L'installation de ${name} ajoute cette app à votre lanceur.`
          : `L'installation de ${name} ajoute ces ${count} apps à votre lanceur.`,
      bundleCountBadge: (count) => (count === 1 ? "1 app" : `${count} apps`),
    },
    publishersPage: {
      title: "Éditeurs",
      lead: "Découvrez les développeurs indépendants, collectifs open source et studios présents sur Flatport.",
      appCount: (count) => (count === 1 ? "1 app" : `${count} apps`),
      backToPublishers: "Tous les éditeurs",
      appsBy: (name) => `Apps de ${name}`,
      website: "Site de l'éditeur",
      installAllButton: (count) => `Tout installer (${count})`,
      installAllDialogTitle: (count, name) => `Installer les ${count} apps de ${name}`,
      installAllDialogSubtitle: (count, name) =>
        `Lancez cette commande dans votre terminal pour installer d'un coup les ${count} apps de ${name}.`,
      installAllCommandLabel: (count) => `Commande d'installation (${count} apps)`,
    },
    tiersPage: {
      title: "Niveaux de confiance",
      lead: "Chaque app sur Flatport est empaquetée, testée sur une vraie machine Linux et classée dans un niveau clair pour savoir d'emblée à quoi vous attendre.",
      currentlyCount: (count, tier) => `${count} apps en niveau ${tier}`,
      goldIntro: "Prête à l'emploi, avec notre niveau d'isolation le plus strict.",
      goldBody: "Les apps Or tournent nativement sur les bureaux Linux modernes avec une mise à l'échelle HiDPI nette, sans demander d'accès supplémentaire à vos dossiers, trousseau ou périphériques.",
      goldBullets: [
        "Testée sur vraie machine sous Wayland natif avec intégration soignée.",
        "Isolation maximale : accès aux fichiers uniquement via les sélecteurs système que vous validez.",
        "Mises à jour propres et automatiques via Flatpak, sans updater interne redondant.",
      ],
      silverIntro: "Native et fluide, avec quelques accès système vérifiés.",
      silverBody: "Les apps Argent fonctionnent nativement comme les apps Or, mais demandent un accès ciblé : trousseau système, dossier Documents/Images ou webcam en direct.",
      silverBullets: [
        "Testée sur vraie machine sous Wayland natif.",
        "Chaque accès supplémentaire est audité et expliqué clairement sur la fiche de l'app.",
        "Passe automatiquement au niveau Or dès que l'éditeur adopte les portails standards.",
      ],
      compatIntro: "Testée et fiable en mode de compatibilité.",
      compatBody: "Les apps Compatibles s'appuient sur XWayland ou un accès matériel dédié tant que l'éditeur ne propose pas encore Wayland nativement.",
      compatBullets: [
        "Installation et lancement propres vérifiés via Flatpak.",
        "Quelques détails comme le zoom fractionnaire peuvent différer d'une app native.",
      ],
      baselineEyebrow: "Standard sur chaque app",
      baselineHeading: "Des garanties de sécurité sur tous les niveaux",
      baselineSubtitle: "Avant de recevoir un badge Or, Argent ou Compatible, chaque paquet passe nos contrôles de sécurité automatisés.",
      baselineItems: [
        {
          title: "Isolée par défaut",
          desc: "Chaque app reste confinée dans sa sandbox : impossible d'exécuter des commandes hôtes ou de fouiller votre dossier personnel.",
        },
        {
          title: "Signature cryptographique",
          desc: "Chaque version et mise à jour est signée par double clé et contrôlée par empreinte, sans installeur opaque.",
        },
        {
          title: "Mises à jour unifiées",
          desc: "Les updaters internes sont désactivés pour tout garder à jour proprement via Flatpak.",
        },
        {
          title: "Testée sur vraie machine",
          desc: "Chaque badge repose sur un test réel sur bureau Linux, jamais sur une simple déclaration.",
        },
      ],
      browseAll: (count) => `Parcourir les ${count} apps`,
    },
    setupPage: {
      title: "Installer Flatport",
      lead: (count) =>
        `Flatport est un dépôt Flatpak standard et signé. Ajoutez-le une seule fois pour installer et mettre à jour nos ${count} apps vérifiées aux côtés de Flathub.`,
      step1Title: "Ajouter le dépôt Flatport",
      step1BodyPrefix: "Lancez cette commande dans votre terminal ou téléchargez ",
      step1BodySuffix: " puis ouvrez le fichier avec votre gestionnaire d'applications.",
      step1CmdLabel: "Ajouter le dépôt distant",
      downloadManifest: "Télécharger repo.flatpakrepo",
      step2Title: "Installer et garder vos apps à jour",
      step2Body: "Installez n'importe quelle app par son App ID et recevez automatiquement les mises à jour signées via Flatpak.",
      step2ExampleLabel: "Exemple : installer Helium Browser",
      step2UpdateLabel: "Mettre à jour toutes vos apps",
      endpointsTitle: "Adresses du dépôt et double signature GPG",
      endpointsBodyPrefix: "Chaque commit et métadonnée sur Flatport est signé avec deux clés RSA-4096 indépendantes pour permettre une rotation sans coupure. Les deux clés publiques sont intégrées dans ",
      endpointsBodySuffix: ".",
      ostreeRemote: "Dépôt OSTree :",
      repoManifest: "Manifeste :",
      catalogJson: "Catalogue JSON :",
      signingKey1: "Clé de signature 1 :",
      signingKey2: "Clé de signature 2 :",
    },
  },
  de: {
    nav: {
      catalog: "Katalog",
      publishers: "Anbieter",
      tiers: "Stufen",
      setup: "Einrichten",
      addRepo: "Quelle hinzufügen",
      themeLabel: "Design wechseln",
      languageLabel: "Sprache",
    },
    footer: {
      tagline: "Handverlesene, auf echter Hardware getestete Linux-Flatpaks · Dual-GPG-signiert",
    },
    home: {
      eyebrow: "Flatpak-Quelle · Dual-GPG-signiert",
      titleLead: "Handverlesene Linux-Apps,",
      titleAccent: "auf echter Hardware getestet.",
      subtitle:
        "Echte Flatpaks mit strikter Sandbox, nativem Wayland, ARM64-Support und klaren Vertrauensstufen: Gold, Silber und Kompatibel.",
      addRepoCta: "Flatport-Quelle hinzufügen",
      howTiersWork: "Stufen im Überblick",
      terminalSetup: "Per Terminal einrichten",
      verifiedApps: "geprüfte Apps",
      searchPlaceholder: "Apps, Entwickler oder App-ID suchen…",
      all: "Alle",
      allCategories: "Alle Kategorien",
      supportsLocaleFilter: (langName) => `Auf ${langName}`,
      sortLabel: "Apps sortieren",
      sortFeatured: "Empfohlen",
      sortRecentlyUpdated: "Zuletzt aktualisiert",
      sortMostInstalled: "Meistinstalliert",
      sortMostStarred: "Meiste Sterne",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Zuletzt aktualisiert",
      recentlyUpdatedSubtitle: "Frisch geprüfte Releases auf Flatport",
      recentlyUpdatedAction: "Nach Datum sortieren",
      showing: (shown, total) => `${shown} von ${total} Apps`,
      resetFilters: "Filter zurücksetzen",
      emptyTitle: "Keine passenden Apps gefunden.",
      emptySubtitle: "Suche zurücksetzen oder eine andere Stufe wählen.",
    },
    tiers: {
      gold: {label: "Gold", summary: "Läuft auf Anhieb sauber – mit unserer strengsten Sandbox."},
      silver: {label: "Silber", summary: "Läuft nativ, mit gezielten und geprüften Systemrechten."},
      compatible: {label: "Kompatibel", summary: "Getestet und zuverlässig im Kompatibilitätsmodus."},
      pending: {label: "Ausstehend", summary: "Paketiert; der Praxistest auf Hardware steht noch aus."},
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
      "xwayland-required": "Läuft über X11-Kompatibilität (noch kein natives Wayland)",
      "proprietary-extra-data": "Lädt bei der Installation das offizielle Herstellerpaket mit SHA-256-Prüfung",
      "gpu-hardware-access": "Direkter GPU-Zugriff für Grafikbeschleunigung oder lokales Compute",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "System-Schlüsselbund",
        reason: "Speichert Sitzungen und Tokens verschlüsselt im Schlüsselbund statt im Klartext.",
      },
      "documents-folder-access": {
        title: "Ordner Dokumente",
        reason: "Öffnet, speichert und verwaltet Projekte direkt im Ordner Dokumente.",
      },
      "pictures-folder-access": {
        title: "Ordner Bilder",
        reason: "Importiert, durchsucht und exportiert Bilder direkt aus dem Ordner Bilder.",
      },
      "videos-folder-access": {
        title: "Ordner Videos",
        reason: "Öffnet und exportiert Videodateien direkt im Ordner Videos.",
      },
      "music-folder-access": {
        title: "Ordner Musik",
        reason: "Liest deine lokale Musikbibliothek im Ordner Musik ein und spielt sie ab.",
      },
      "media-folders-access": {
        title: "Medienordner",
        reason: "Importiert und speichert Dateien direkt in Dokumente, Bilder, Videos und Musik.",
      },
      "direct-camera-v4l2": {
        title: "Webcam-Zugriff",
        reason: "Für Videoanrufe und Aufnahmen nötig, bis die App das Standard-Kameraportal nutzt.",
      },
      "usb-license-dongle": {
        title: "USB-Lizenzdongle",
        reason: "Erkennt deinen USB-Lizenzschlüssel zum Freischalten von Pro-Funktionen.",
      },
      "xwayland-required": {
        title: "X11-Kompatibilitätsmodus",
        reason: "Läuft über XWayland, weil die App noch kein natives Wayland unterstützt.",
      },
      "proprietary-extra-data": {
        title: "Geprüfter Hersteller-Download",
        reason: "Lädt das offizielle Herstellerpaket bei der Installation herunter und prüft die SHA-256-Summe.",
      },
      "gpu-hardware-access": {
        title: "GPU-Hardwarezugriff",
        reason: "Nutzt deine Grafikkarte direkt für Hardware-Rendering, Encoding oder lokales Compute.",
      },
    },
    copy: {copy: "Kopieren", copied: "Kopiert"},
    search: {
      trigger: "Suchen…",
      triggerLabel: "Apps und Anbieter durchsuchen",
      placeholder: "Apps, Anbieter, Kategorien oder App-ID suchen…",
      appsHeading: "Apps",
      featuredAppsHeading: "Empfohlene Apps",
      publishersHeading: "Anbieter",
      emptyTitle: "Keine Treffer gefunden",
      emptySubtitle: "Probier einen anderen Namen, eine Kategorie oder eine App-ID.",
      navigateHint: "Navigieren",
      openHint: "Öffnen",
      closeHint: "Schließen",
      clearSearch: "Suche leeren",
      resultsCount: (count) => (count === 1 ? "1 Treffer" : `${count} Treffer`),
    },
    badge: {
      embedButton: "Badge einbetten",
      dialogTitle: "Get it on Flatport Badge",
      dialogSubtitle: (name) =>
        `Binde das offizielle Flatport-Badge in die README oder Website von ${name} ein.`,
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
      installViaTerminal: "Per Terminal installieren",
      moreInstallOptions: "Weitere Installationsoptionen",
      copyInstallCommand: "Installationsbefehl kopieren",
      copyRunCommand: "Startbefehl kopieren",
      copyAppId: "App-ID kopieren",
      terminalInstructions: "Terminal-Anleitung…",
      copiedInstallCommand: "Installationsbefehl kopiert",
      copiedRunCommand: "Startbefehl kopiert",
      copiedAppId: "App-ID kopiert",
      userInstallToggleLabel: "Nur für mich (--user)",
      userInstallToggleHint: "Installiert für dein Konto ohne Administratorrechte.",
      firstTimeRemoteDrawer: "Neu hier? Flatport-Quelle hinzufügen",
      terminalDialogTitle: (name) => `${name} per Terminal installieren`,
      terminalDialogSubtitle:
        "Führe diesen Befehl im Terminal aus, um die App direkt über Flatport zu installieren.",
      terminalDialogRemoteNote: "Flatport-Quelle noch nicht eingerichtet?",
      whyFlatportTitle: "Vorteile auf Flatport",
      developerApproved: "Vom Entwickler bestätigt",
      developerApprovedTrust: "Vom offiziellen Entwickler bestätigt",
      viewApprovalProof: "Nachweis ansehen",
      installLabel: "Mit Flatpak installieren (nach Einrichten der Flatport-Quelle)",
      addRepoBtn: "Flatport hinzufügen",
      setupGuideBtn: "Anleitung",
      about: (name) => `Über ${name}`,
      releaseNotes: "Versionshinweise",
      showOlderReleases: (n) =>
        n === 1 ? "1 ältere Version anzeigen" : `${n} ältere Versionen anzeigen`,
      hideOlderReleases: "Ältere Versionen ausblenden",
      trustTitle: "Vertrauen & Sicherheit",
      hardwareTested: "Von Flatport auf echter Hardware getestet",
      nativeWayland: "Nativ unter Wayland",
      x11Compat: "Läuft im X11-Kompatibilitätsmodus",
      strictSandbox: "Strengste Sandbox, ohne zusätzliche Systemrechte",
      disclosedSandbox: "Geprüfte Sandbox mit den unten erklärten Rechten",
      worksOffline: "Offline nutzbar",
      worksOfflineTrust: "Läuft offline — kein Netzwerkzugriff in der Sandbox",
      provenanceTrust: {
        source: "Aus öffentlichem Quellcode in transparenter CI gebaut",
        repackaged: "Offizielles Release von Flatport sauber paketiert & signiert",
        "extra-data": "Lädt bei der Installation das offizielle Herstellerpaket mit SHA-256-Prüfung",
      },
      reviewedPermissions: "Geprüfte Berechtigungen",
      learnTiers: "So funktionieren Gold, Silber & Kompatibel →",
      packageDetails: "Paketdetails",
      appId: "App-ID",
      packaging: "Bereitstellung",
      packagingVendor: "Geprüfter Hersteller-Download",
      packagingHosted: "Direkt über Flatport",
      provenance: "Herkunft",
      provenanceLabel: {
        source: "Aus Quellcode",
        repackaged: "Offizielles Release",
        "extra-data": "Herstellerpaket (SHA-256)",
      },
      architectures: "Architekturen",
      runtime: "Runtime",
      languages: "Sprachen",
      languageCount: (count) => (count === 1 ? "1 Sprache" : `${count} Sprachen`),
      englishOnly: "Nur Englisch",
      viewLanguages: "Unterstützte Sprachen ansehen",
      supportsCurrentLanguage: (langName) => `Auf ${langName}`,
      languagesModalTitle: (name) => `Sprachen von ${name}`,
      languagesModalSubtitle: (count) =>
        `Geprüfte Oberflächensprachen in diesem Paket (${count}).`,
      license: "Lizenz",
      proprietary: "Proprietär",
      viewLicense: "Lizenz ansehen",
      licenseModalTitle: (name) => `Lizenz für ${name}`,
      proprietaryNotice:
        "Diese App ist proprietäre Software und unterliegt den offiziellen Lizenzbedingungen des Herstellers. Der Quellcode steht nicht unter einer freien Lizenz.",
      openVendorTerms: "Offizielle Lizenzbedingungen",
      spdxReference: "Vollständigen SPDX-Lizenztext öffnen",
      close: "Schließen",
      projectWebsite: "Projekt-Website",
      reportIssue: "Problem melden",
      viewManifest: "Manifest auf GitHub ansehen",
      reportPackagingIssue: "Paketierungsproblem melden",
      buildProvenanceCi: "Build-Herkunft & CI-Läufe",
      installs30dChip: (formatted) => `${formatted} Installationen / 30 T.`,
      installsLast30Days: (count) => `${count.toLocaleString()} Installationen in 30 Tagen`,
      retina: "Retina",
      zoom: "Vergrößern",
      moreBy: (name) => `Mehr von ${name}`,
      viewAllBy: "Anbieterseite →",
      similarApps: "Ähnliche Apps",
      browseCatalog: "Gesamten Katalog ansehen →",
      includesAppsChip: (count) => (count === 1 ? "Enthält 1 App" : `Enthält ${count} Apps`),
      includedAppsTitle: "In diesem Paket enthalten",
      includedAppsSubtitle: (name, count) =>
        count === 1
          ? `Mit ${name} landet diese App direkt in deinem Starter.`
          : `Mit ${name} landen diese ${count} Apps direkt in deinem Starter.`,
      bundleCountBadge: (count) => (count === 1 ? "1 App" : `${count} Apps`),
    },
    publishersPage: {
      title: "Anbieter",
      lead: "Entdecke die unabhängigen Entwickler, Open-Source-Teams und Unternehmen hinter den Apps auf Flatport.",
      appCount: (count) => (count === 1 ? "1 App" : `${count} Apps`),
      backToPublishers: "Alle Anbieter",
      appsBy: (name) => `Apps von ${name}`,
      website: "Anbieter-Website",
      installAllButton: (count) => `Alle ${count} installieren`,
      installAllDialogTitle: (count, name) => `Alle ${count} Apps von ${name} installieren`,
      installAllDialogSubtitle: (count, name) =>
        `Führe diesen Befehl im Terminal aus, um alle ${count} Apps von ${name} auf einmal zu installieren.`,
      installAllCommandLabel: (count) => `Installationsbefehl (${count} Apps)`,
    },
    tiersPage: {
      title: "Vertrauensstufen",
      lead: "Jede App auf Flatport wird auf echter Linux-Hardware getestet und klar eingestuft – so weißt du schon vor dem Klick, wie sauber sie läuft und welche Rechte sie braucht.",
      currentlyCount: (count, tier) => `${count} Apps mit Stufe ${tier}`,
      goldIntro: "Läuft auf Anhieb sauber – mit unserer strengsten Sandbox.",
      goldBody: "Gold-Apps laufen nativ auf modernen Linux-Desktops mit gestochen scharfer HiDPI-Skalierung und brauchen keine zusätzlichen Ordner-, Schlüsselbund- oder Gerätezugriffe.",
      goldBullets: [
        "Auf echter Hardware nativ unter Wayland getestet.",
        "Strikte Sandbox: Dateizugriff nur über von dir freigegebene Systemdialoge.",
        "Saubere Updates über Flatpak statt eigener Hintergrund-Updater.",
      ],
      silverIntro: "Läuft nativ, mit gezielten und geprüften Systemrechten.",
      silverBody: "Silber-Apps laufen genauso nativ wie Gold, benötigen aber eng begrenzte Berechtigungen – etwa den System-Schlüsselbund, den Dokumente-Ordner oder direkten Webcam-Zugriff.",
      silverBullets: [
        "Auf echter Hardware nativ unter Wayland getestet.",
        "Jedes zusätzliche Recht ist geprüft und verständlich auf der App-Seite erklärt.",
        "Steigt automatisch zu Gold auf, sobald strengere Portale unterstützt werden.",
      ],
      compatIntro: "Getestet und zuverlässig im Kompatibilitätsmodus.",
      compatBody: "Kompatible Apps nutzen XWayland oder speziellen Hardwarezugriff, solange vom Hersteller noch kein natives Wayland verfügbar ist.",
      compatBullets: [
        "Saubere Installation und zuverlässiger Start über Flatpak getestet.",
        "Details wie fraktionale Skalierung können sich von nativen Apps unterscheiden.",
      ],
      baselineEyebrow: "Standard bei jeder App",
      baselineHeading: "Sicherheitsstandards auf allen Stufen",
      baselineSubtitle: "Bevor eine App Gold, Silber oder Kompatibel erhält, besteht sie unsere automatisierten Sicherheits- und Paketprüfungen.",
      baselineItems: [
        {
          title: "Standardmäßig isoliert",
          desc: "Apps bleiben in ihrer Sandbox und können weder Host-Befehle ausführen noch unbemerkt dein Home-Verzeichnis durchsuchen.",
        },
        {
          title: "Kryptografisch signiert",
          desc: "Jedes Release und jedes Update ist doppelt signiert und per Prüfsumme abgesichert – keine ungeprüften Stub-Installer.",
        },
        {
          title: "Ein sauberer Update-Kanal",
          desc: "Eingebaute Auto-Updater sind deaktiviert, damit alle Apps verlässlich über Flatpak aktuell bleiben.",
        },
        {
          title: "Auf echter Hardware getestet",
          desc: "Jede Stufe basiert auf echten Tests auf Linux-Desktops – nie auf bloßen Herstellerangaben.",
        },
      ],
      browseAll: (count) => `Alle ${count} Apps entdecken`,
    },
    setupPage: {
      title: "Flatport einrichten",
      lead: (count) =>
        `Flatport ist ein reguläres, signiertes Flatpak-Repository. Einmal hinzufügen genügt, um alle ${count} geprüften Apps neben Flathub zu nutzen.`,
      step1Title: "Flatport-Quelle hinzufügen",
      step1BodyPrefix: "Führe diesen Befehl im Terminal aus oder lade ",
      step1BodySuffix: " herunter und öffne die Datei in deiner Software-Verwaltung.",
      step1CmdLabel: "Quelle hinzufügen",
      downloadManifest: "repo.flatpakrepo herunterladen",
      step2Title: "Apps installieren und aktuell halten",
      step2Body: "Installiere jede App über ihre App-ID und erhalte automatisch signierte Updates über Flatpak.",
      step2ExampleLabel: "Beispiel: Helium Browser installieren",
      step2UpdateLabel: "Alle installierten Apps aktualisieren",
      endpointsTitle: "Endpunkte & Dual-GPG-Signatur",
      endpointsBodyPrefix: "Jeder Commit, AppStream-Katalog und jede Zusammenfassung wird mit zwei unabhängigen RSA-4096-Schlüsseln signiert. Beide öffentlichen Schlüssel stecken direkt in ",
      endpointsBodySuffix: ".",
      ostreeRemote: "OSTree-Remote:",
      repoManifest: "Repo-Manifest:",
      catalogJson: "Katalog-JSON:",
      signingKey1: "Signierschlüssel 1:",
      signingKey2: "Signierschlüssel 2:",
    },
  },
  es: {
    nav: {
      catalog: "Catálogo",
      publishers: "Editores",
      tiers: "Niveles",
      setup: "Instalación",
      addRepo: "Añadir repo",
      themeLabel: "Cambiar tema",
      languageLabel: "Idioma",
    },
    footer: {
      tagline: "Apps de Linux seleccionadas, optimizadas y probadas en hardware real · Doble firma GPG",
    },
    home: {
      eyebrow: "Repositorio Flatpak · Doble firma GPG",
      titleLead: "Apps de Linux seleccionadas,",
      titleAccent: "probadas en hardware real.",
      subtitle:
        "Flatpaks reales bien aislados, nativos en Wayland, listos para ARM64 y clasificados en niveles claros: Oro, Plata y Compatible.",
      addRepoCta: "Añadir repositorio Flatport",
      howTiersWork: "Cómo funcionan los niveles",
      terminalSetup: "Instalar por terminal",
      verifiedApps: "apps verificadas",
      searchPlaceholder: "Buscar apps, editores o App ID…",
      all: "Todas",
      allCategories: "Todas las categorías",
      supportsLocaleFilter: (langName) => `En ${langName}`,
      sortLabel: "Ordenar apps",
      sortFeatured: "Destacadas",
      sortRecentlyUpdated: "Recientes",
      sortMostInstalled: "Más instaladas",
      sortMostStarred: "Más estrellas",
      sortAZ: "A–Z",
      recentlyUpdatedTitle: "Recién actualizadas",
      recentlyUpdatedSubtitle: "Últimas versiones verificadas en Flatport",
      recentlyUpdatedAction: "Ver recientes",
      showing: (shown, total) => `${shown} de ${total} apps`,
      resetFilters: "Restablecer",
      emptyTitle: "No hay apps que coincidan.",
      emptySubtitle: "Prueba otra búsqueda o cambia los filtros.",
    },
    tiers: {
      gold: {label: "Oro", summary: "Lista para usar, con nuestro nivel de aislamiento más estricto."},
      silver: {label: "Plata", summary: "Funciona de forma nativa, con permisos específicos revisados."},
      compatible: {label: "Compatible", summary: "Probada y fiable en modo de compatibilidad."},
      pending: {label: "Pendiente", summary: "Empaquetada; pendiente de prueba en hardware real."},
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
      "documents-folder-access": "Accede a tu carpeta Documentos",
      "pictures-folder-access": "Accede a tu carpeta Imágenes",
      "videos-folder-access": "Accede a tu carpeta Vídeos",
      "music-folder-access": "Accede a tu carpeta Música",
      "media-folders-access": "Accede a tus carpetas multimedia (Documentos, Imágenes, Vídeos y Música)",
      "direct-camera-v4l2": "Acceso directo a la webcam (hasta adoptar el portal de Cámara)",
      "usb-license-dongle": "Acceso USB para llaves de licencia físicas",
      "xwayland-required": "Funciona mediante compatibilidad X11 (aún sin Wayland nativo)",
      "proprietary-extra-data": "Descarga el binario oficial al instalar y verifica su suma SHA-256",
      "gpu-hardware-access": "Acceso directo a la GPU para aceleración gráfica o cómputo",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "Llavero del sistema",
        reason: "Guarda tus sesiones y tokens cifrados en el llavero del escritorio en lugar de texto plano.",
      },
      "documents-folder-access": {
        title: "Carpeta Documentos",
        reason: "Permite abrir, guardar y organizar proyectos directamente en tu carpeta Documentos.",
      },
      "pictures-folder-access": {
        title: "Carpeta Imágenes",
        reason: "Permite explorar, importar y exportar imágenes directamente desde Imágenes.",
      },
      "videos-folder-access": {
        title: "Carpeta Vídeos",
        reason: "Permite abrir y exportar archivos de vídeo directamente en tu carpeta Vídeos.",
      },
      "music-folder-access": {
        title: "Carpeta Música",
        reason: "Permite explorar y reproducir tu biblioteca de audio local en Música.",
      },
      "media-folders-access": {
        title: "Carpetas multimedia",
        reason: "Permite importar y guardar archivos en Documentos, Imágenes, Vídeos y Música.",
      },
      "direct-camera-v4l2": {
        title: "Acceso a la webcam",
        reason: "Necesario para videollamadas y captura hasta que la app adopte el portal estándar de cámara.",
      },
      "usb-license-dongle": {
        title: "Llave USB de licencia",
        reason: "Detecta tu llave física conectada por USB para activar las funciones profesionales.",
      },
      "xwayland-required": {
        title: "Modo compatible X11",
        reason: "Muestra la app mediante XWayland porque todavía no soporta Wayland de forma nativa.",
      },
      "proprietary-extra-data": {
        title: "Descarga oficial verificada",
        reason: "Descarga el paquete oficial del fabricante al instalar y verifica su suma SHA-256.",
      },
      "gpu-hardware-access": {
        title: "Acceso directo a GPU",
        reason: "Usa tu tarjeta gráfica directamente para renderizado acelerado, codificación o cómputo local.",
      },
    },
    copy: {copy: "Copiar", copied: "Copiado"},
    search: {
      trigger: "Buscar…",
      triggerLabel: "Buscar apps y editores",
      placeholder: "Buscar apps, editores, categorías o App ID…",
      appsHeading: "Apps",
      featuredAppsHeading: "Apps destacadas",
      publishersHeading: "Editores",
      emptyTitle: "Sin resultados",
      emptySubtitle: "Prueba con otro nombre, categoría o App ID.",
      navigateHint: "Navegar",
      openHint: "Abrir",
      closeHint: "Cerrar",
      clearSearch: "Limpiar",
      resultsCount: (count) => (count === 1 ? "1 resultado" : `${count} resultados`),
    },
    badge: {
      embedButton: "Insertar insignia",
      dialogTitle: "Insignia Get it on Flatport",
      dialogSubtitle: (name) =>
        `Añade la insignia oficial de Flatport al README o sitio web de ${name}.`,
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
      terminalInstructions: "Instalación por terminal…",
      copiedInstallCommand: "Comando de instalación copiado",
      copiedRunCommand: "Comando de ejecución copiado",
      copiedAppId: "App ID copiado",
      userInstallToggleLabel: "Solo mi usuario (--user)",
      userInstallToggleHint: "Instala solo en tu cuenta, sin permisos de administrador.",
      firstTimeRemoteDrawer: "¿Primera vez? Añadir repositorio Flatport",
      terminalDialogTitle: (name) => `Instalar ${name} por terminal`,
      terminalDialogSubtitle:
        "Ejecuta este comando en tu terminal para instalarla directamente desde Flatport.",
      terminalDialogRemoteNote: "¿Aún no has añadido el repositorio Flatport?",
      whyFlatportTitle: "Ventajas en Flatport",
      developerApproved: "Aprobada por el autor",
      developerApprovedTrust: "Aprobada por el desarrollador oficial",
      viewApprovalProof: "Ver verificación",
      installLabel: "Instalar con Flatpak (tras añadir el repositorio Flatport)",
      addRepoBtn: "Añadir Flatport",
      setupGuideBtn: "Guía de instalación",
      about: (name) => `Acerca de ${name}`,
      releaseNotes: "Notas de la versión",
      showOlderReleases: (n) =>
        n === 1 ? "Ver 1 versión anterior" : `Ver ${n} versiones anteriores`,
      hideOlderReleases: "Ocultar anteriores",
      trustTitle: "Confianza y seguridad",
      hardwareTested: "Probada en hardware real por Flatport",
      nativeWayland: "Nativa en Wayland",
      x11Compat: "Modo compatible X11 (XWayland)",
      strictSandbox: "Sandbox estricto, sin permisos extra en el equipo",
      disclosedSandbox: "Sandbox revisado con los permisos detallados abajo",
      worksOffline: "Sin conexión",
      worksOfflineTrust: "Funciona sin conexión — sin acceso a red en el sandbox",
      provenanceTrust: {
        source: "Compilada desde código fuente público en CI abierta",
        repackaged: "Release oficial empaquetado y firmado por Flatport",
        "extra-data": "Descarga el binario oficial al instalar y verifica su suma SHA-256",
      },
      reviewedPermissions: "Permisos revisados",
      learnTiers: "Cómo funcionan Oro, Plata y Compatible →",
      packageDetails: "Detalles del paquete",
      appId: "App ID",
      packaging: "Distribución",
      packagingVendor: "Descarga oficial verificada",
      packagingHosted: "Alojado en Flatport",
      provenance: "Origen",
      provenanceLabel: {
        source: "Desde código fuente",
        repackaged: "Release oficial",
        "extra-data": "Binario oficial (SHA-256)",
      },
      architectures: "Arquitecturas",
      runtime: "Runtime",
      languages: "Idiomas",
      languageCount: (count) => (count === 1 ? "1 idioma" : `${count} idiomas`),
      englishOnly: "Solo inglés",
      viewLanguages: "Ver idiomas disponibles",
      supportsCurrentLanguage: (langName) => `En ${langName}`,
      languagesModalTitle: (name) => `Idiomas de ${name}`,
      languagesModalSubtitle: (count) =>
        `Traducciones de interfaz verificadas en este paquete (${count}).`,
      license: "Licencia",
      proprietary: "Propietaria",
      viewLicense: "Ver licencia",
      licenseModalTitle: (name) => `Licencia de ${name}`,
      proprietaryNotice:
        "Esta app es software propietario distribuido bajo los términos oficiales de su fabricante. Su código fuente no tiene licencia libre para modificación ni redistribución.",
      openVendorTerms: "Licencia y términos oficiales",
      spdxReference: "Leer el texto completo SPDX",
      close: "Cerrar",
      projectWebsite: "Sitio oficial",
      reportIssue: "Reportar un problema",
      viewManifest: "Ver manifiesto en GitHub",
      reportPackagingIssue: "Reportar fallo de paquete",
      buildProvenanceCi: "Builds y procedencia CI",
      installs30dChip: (formatted) => `${formatted} instalaciones / 30 d`,
      installsLast30Days: (count) => `${count.toLocaleString()} instalaciones en 30 días`,
      retina: "Retina",
      zoom: "Ampliar",
      moreBy: (name) => `Más de ${name}`,
      viewAllBy: "Ver editor →",
      similarApps: "Apps similares",
      browseCatalog: "Ver todo el catálogo →",
      includesAppsChip: (count) => (count === 1 ? "Incluye 1 app" : `Incluye ${count} apps`),
      includedAppsTitle: "Incluido en este paquete",
      includedAppsSubtitle: (name, count) =>
        count === 1
          ? `Al instalar ${name} se añade esta app a tu lanzador.`
          : `Al instalar ${name} se añaden estas ${count} apps a tu lanzador.`,
      bundleCountBadge: (count) => (count === 1 ? "1 app" : `${count} apps`),
    },
    publishersPage: {
      title: "Editores",
      lead: "Descubre a los desarrolladores independientes, equipos open source y compañías detrás de las apps de Flatport.",
      appCount: (count) => (count === 1 ? "1 app" : `${count} apps`),
      backToPublishers: "Todos los editores",
      appsBy: (name) => `Apps de ${name}`,
      website: "Sitio del editor",
      installAllButton: (count) => `Instalar las ${count}`,
      installAllDialogTitle: (count, name) => `Instalar las ${count} apps de ${name}`,
      installAllDialogSubtitle: (count, name) =>
        `Ejecuta este comando en tu terminal para instalar a la vez las ${count} apps de ${name}.`,
      installAllCommandLabel: (count) => `Comando de instalación (${count} apps)`,
    },
    tiersPage: {
      title: "Niveles de confianza",
      lead: "Cada app de Flatport se empaqueta, se prueba en hardware Linux real y recibe un nivel claro para que sepas al instante cómo funciona y qué permisos solicita.",
      currentlyCount: (count, tier) => `${count} apps en nivel ${tier}`,
      goldIntro: "Lista para usar, con nuestro nivel de aislamiento más estricto.",
      goldBody: "Las apps Oro funcionan de forma nativa en escritorios Linux modernos con escalado HiDPI nítido y sin pedir permisos adicionales de carpetas, llavero o dispositivos.",
      goldBullets: [
        "Probada en hardware real sobre Wayland nativo.",
        "Sandbox estricto: acceso a archivos solo mediante los selectores que tú apruebas.",
        "Actualizaciones limpias con Flatpak, sin actualizadores internos redundantes.",
      ],
      silverIntro: "Funciona de forma nativa, con permisos específicos revisados.",
      silverBody: "Las apps Plata corren de forma nativa igual que Oro, pero requieren algún permiso acotado: llavero del sistema, carpeta Documentos o acceso directo a la webcam.",
      silverBullets: [
        "Probada en hardware real sobre Wayland nativo.",
        "Cada permiso adicional está auditado y explicado claramente en la ficha.",
        "Sube a Oro automáticamente en cuanto el proyecto adopta portales más estrictos.",
      ],
      compatIntro: "Probada y fiable en modo de compatibilidad.",
      compatBody: "Las apps Compatibles utilizan XWayland o acceso de hardware dedicado mientras el proyecto no ofrezca soporte nativo de Wayland.",
      compatBullets: [
        "Instalación y arranque limpios verificados mediante Flatpak.",
        "Detalles como el escalado fraccionario pueden variar frente a apps nativas.",
      ],
      baselineEyebrow: "De serie en cada app",
      baselineHeading: "Seguridad garantizada en todos los niveles",
      baselineSubtitle: "Antes de recibir la insignia Oro, Plata o Compatible, cada paquete supera nuestras comprobaciones automáticas de seguridad.",
      baselineItems: [
        {
          title: "Aislada por defecto",
          desc: "Cada app permanece en su sandbox y no puede ejecutar comandos en el equipo ni explorar tu carpeta personal.",
        },
        {
          title: "Firma criptográfica",
          desc: "Cada versión y actualización lleva doble firma y suma verificada, sin instaladores opacos.",
        },
        {
          title: "Actualizaciones unificadas",
          desc: "Los actualizadores internos se desactivan para mantener todo al día de forma limpia con Flatpak.",
        },
        {
          title: "Probada en hardware real",
          desc: "Cada insignia se respalda con pruebas reales en escritorios Linux, nunca con autodeclaraciones.",
        },
      ],
      browseAll: (count) => `Explorar las ${count} apps`,
    },
    setupPage: {
      title: "Instalar Flatport",
      lead: (count) =>
        `Flatport es un repositorio Flatpak estándar y firmado. Añádelo una vez para instalar y actualizar las ${count} apps verificadas junto a Flathub.`,
      step1Title: "Añadir el repositorio Flatport",
      step1BodyPrefix: "Ejecuta este comando en tu terminal o descarga ",
      step1BodySuffix: " y ábrelo con tu centro de software.",
      step1CmdLabel: "Añadir repositorio remoto",
      downloadManifest: "Descargar repo.flatpakrepo",
      step2Title: "Instalar y mantener las apps al día",
      step2Body: "Instala cualquier app por su App ID y recibe actualizaciones firmadas automáticamente con Flatpak.",
      step2ExampleLabel: "Ejemplo: instalar Helium Browser",
      step2UpdateLabel: "Actualizar todas las apps instaladas",
      endpointsTitle: "Direcciones y doble firma GPG",
      endpointsBodyPrefix: "Cada commit y catálogo en Flatport está firmado con dos claves RSA-4096 independientes para rotar claves sin interrupciones. Ambas claves públicas vienen incluidas en ",
      endpointsBodySuffix: ".",
      ostreeRemote: "Repositorio OSTree:",
      repoManifest: "Manifiesto:",
      catalogJson: "Catálogo JSON:",
      signingKey1: "Clave de firma 1:",
      signingKey2: "Clave de firma 2:",
    },
  },
  ja: {
    nav: {
      catalog: "カタログ",
      publishers: "パブリッシャー",
      tiers: "信頼レベル",
      setup: "セットアップ",
      addRepo: "リポジトリ追加",
      themeLabel: "テーマ切替",
      languageLabel: "言語",
    },
    footer: {
      tagline: "厳選・実機検証済みのLinux向けFlatpakカタログ · デュアルGPG署名",
    },
    home: {
      eyebrow: "Flatpak リポジトリ · デュアルGPG署名",
      titleLead: "厳選したLinuxアプリを、",
      titleAccent: "実機で徹底検証。",
      subtitle:
        "厳格なサンドボックス、Waylandネイティブ対応、ARM64ビルド、そしてGold・Silver・Compatibleの明快な信頼レベルを備えたFlatpakカタログです。",
      addRepoCta: "Flatportリポジトリを追加",
      howTiersWork: "信頼レベルを見る",
      terminalSetup: "ターミナルで設定",
      verifiedApps: "検証済みアプリ",
      searchPlaceholder: "アプリ名・開発元・App IDで検索…",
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
      recentlyUpdatedSubtitle: "Flatportで新しく検証されたリリース",
      recentlyUpdatedAction: "更新順で見る",
      showing: (shown, total) => `${total}件中 ${shown}件を表示`,
      resetFilters: "条件をリセット",
      emptyTitle: "条件に合うアプリが見つかりません。",
      emptySubtitle: "検索語をクリアするか、別の条件をお試しください。",
    },
    tiers: {
      gold: {label: "Gold", summary: "最も厳格なプライバシー保護のもと、そのまま快適に使えます。"},
      silver: {label: "Silver", summary: "ネイティブに動作し、必要な最小限の権限のみを明示しています。"},
      compatible: {label: "Compatible", summary: "互換モードで安定動作することを実機で確認済みです。"},
      pending: {label: "検証待ち", summary: "パッケージ化済み。実機での動作検証待ちです。"},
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
      "secret-service-keyring": "ログイン情報をシステムのキーリングに保存します",
      "documents-folder-access": "ドキュメントフォルダにアクセスします",
      "pictures-folder-access": "ピクチャフォルダにアクセスします",
      "videos-folder-access": "ビデオフォルダにアクセスします",
      "music-folder-access": "ミュージックフォルダにアクセスします",
      "media-folders-access": "メディアフォルダ（ドキュメント・画像・動画・音楽）にアクセスします",
      "direct-camera-v4l2": "Webカメラに直接アクセスします（カメラポータル対応まで）",
      "usb-license-dongle": "ハードウェアライセンスドングル用にUSBへアクセスします",
      "xwayland-required": "X11互換モードで動作します（ネイティブWayland未対応）",
      "proprietary-extra-data": "導入時に公式バイナリを取得し、SHA-256で検証します",
      "gpu-hardware-access": "描画や計算高速化のためGPUに直接アクセスします",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "システムキーリング",
        reason: "セッション情報やトークンを平文ではなく暗号化されたキーリングに安全に保管します。",
      },
      "documents-folder-access": {
        title: "ドキュメントフォルダ",
        reason: "ドキュメントフォルダ内のプロジェクトを直接開いて保存・管理するために必要です。",
      },
      "pictures-folder-access": {
        title: "ピクチャフォルダ",
        reason: "ピクチャフォルダの画像を直接閲覧・読み込み・書き出しするために必要です。",
      },
      "videos-folder-access": {
        title: "ビデオフォルダ",
        reason: "ビデオフォルダ内の動画を直接開いたり書き出したりするために必要です。",
      },
      "music-folder-access": {
        title: "ミュージックフォルダ",
        reason: "ミュージックフォルダ内のローカル音源を読み込んで再生するために必要です。",
      },
      "media-folders-access": {
        title: "メディアフォルダ",
        reason: "ドキュメント・画像・動画・音楽フォルダから素材を読み込み、書き出すために必要です。",
      },
      "direct-camera-v4l2": {
        title: "Webカメラアクセス",
        reason: "標準カメラポータルに対応するまで、ビデオ通話や撮影のためカメラに直接接続します。",
      },
      "usb-license-dongle": {
        title: "USBライセンスドングル",
        reason: "USB接続された物理ライセンスキーを認識してプロ機能を有効にします。",
      },
      "xwayland-required": {
        title: "X11互換表示モード",
        reason: "アプリがネイティブWaylandに未対応のため、XWayland経由で表示します。",
      },
      "proprietary-extra-data": {
        title: "公式バイナリの検証取得",
        reason: "ライセンス規定に従い、導入時に公式パッケージを取得してSHA-256ハッシュを検証します。",
      },
      "gpu-hardware-access": {
        title: "GPUハードウェアアクセス",
        reason: "描画・エンコード・ローカル演算を高速化するためグラフィックカードに直接アクセスします。",
      },
    },
    copy: {copy: "コピー", copied: "コピー済み"},
    search: {
      trigger: "検索…",
      triggerLabel: "アプリとパブリッシャーを検索",
      placeholder: "アプリ名・パブリッシャー・カテゴリ・App IDで検索…",
      appsHeading: "アプリ",
      featuredAppsHeading: "おすすめアプリ",
      publishersHeading: "パブリッシャー",
      emptyTitle: "該当する結果がありません",
      emptySubtitle: "別のキーワードやカテゴリ、App IDでお試しください。",
      navigateHint: "選択",
      openHint: "開く",
      closeHint: "閉じる",
      clearSearch: "検索をクリア",
      resultsCount: (count) => `${count}件の結果`,
    },
    badge: {
      embedButton: "バッジを埋め込む",
      dialogTitle: "Get it on Flatport バッジ",
      dialogSubtitle: (name) =>
        `${name} の README や公式サイトに公式 Flatport バッジを掲載できます。`,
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
      installViaTerminal: "ターミナルで導入",
      moreInstallOptions: "その他のインストール方法",
      copyInstallCommand: "インストールコマンドをコピー",
      copyRunCommand: "起動コマンドをコピー",
      copyAppId: "App IDをコピー",
      terminalInstructions: "ターミナルでの導入手順…",
      copiedInstallCommand: "インストールコマンドをコピーしました",
      copiedRunCommand: "起動コマンドをコピーしました",
      copiedAppId: "App IDをコピーしました",
      userInstallToggleLabel: "現在のユーザーのみ (--user)",
      userInstallToggleHint: "管理者権限なしで自分のアカウントにのみ導入します。",
      firstTimeRemoteDrawer: "はじめての方：Flatportリポジトリを追加",
      terminalDialogTitle: (name) => `${name} をターミナルでインストール`,
      terminalDialogSubtitle:
        "ターミナルで以下のコマンドを実行すると、Flatportから直接インストールできます。",
      terminalDialogRemoteNote: "Flatportリポジトリが未登録の場合",
      whyFlatportTitle: "Flatport版のメリット",
      developerApproved: "開発者公認",
      developerApprovedTrust: "公式開発者による公認パッケージ",
      viewApprovalProof: "確認リンク",
      installLabel: "Flatpakでインストール（Flatportリポジトリ登録後）",
      addRepoBtn: "Flatportを追加",
      setupGuideBtn: "セットアップガイド",
      about: (name) => `${name} について`,
      releaseNotes: "リリースノート",
      showOlderReleases: (n) => `過去のリリース ${n} 件を表示`,
      hideOlderReleases: "過去のリリースを閉じる",
      trustTitle: "信頼性と安全性",
      hardwareTested: "Flatportで実機検証済み",
      nativeWayland: "Waylandにネイティブ対応",
      x11Compat: "X11互換モード（XWayland）で動作",
      strictSandbox: "厳格なサンドボックス（追加のシステム権限なし）",
      disclosedSandbox: "審査済みサンドボックス（許可された権限は以下に記載）",
      worksOffline: "オフライン対応",
      worksOfflineTrust: "オフライン動作 — サンドボックスにネットワーク権限なし",
      provenanceTrust: {
        source: "公開ソースコードから透明なCIでビルド",
        repackaged: "公式リリースをFlatportがパッケージ化・署名",
        "extra-data": "導入時に公式バイナリを取得し、SHA-256で検証",
      },
      reviewedPermissions: "審査済みの権限",
      learnTiers: "Gold / Silver / Compatible について →",
      packageDetails: "パッケージ詳細",
      appId: "App ID",
      packaging: "配布方式",
      packagingVendor: "公式バイナリ検証取得",
      packagingHosted: "Flatportホスト",
      provenance: "ビルド元",
      provenanceLabel: {
        source: "ソースからビルド",
        repackaged: "公式リリース",
        "extra-data": "公式バイナリ (SHA-256)",
      },
      architectures: "対応アーキテクチャ",
      runtime: "ランタイム",
      languages: "対応言語",
      languageCount: (count) => `${count} 言語`,
      englishOnly: "英語のみ",
      viewLanguages: "対応言語を見る",
      supportsCurrentLanguage: (langName) => `${langName}対応`,
      languagesModalTitle: (name) => `${name} の対応言語`,
      languagesModalSubtitle: (count) =>
        `このパッケージに含まれる検証済みUI翻訳（${count}言語）。`,
      license: "ライセンス",
      proprietary: "プロプライエタリ",
      viewLicense: "ライセンスを見る",
      licenseModalTitle: (name) => `${name} のライセンス`,
      proprietaryNotice:
        "このアプリは開発元の公式ライセンスと利用規約のもと提供されるプロプライエタリソフトウェアです。ソースコードはオープンソースとして公開されていません。",
      openVendorTerms: "公式ライセンスを開く",
      spdxReference: "SPDXライセンス全文を見る",
      close: "閉じる",
      projectWebsite: "公式サイト",
      reportIssue: "問題を報告",
      viewManifest: "GitHubでマニフェストを見る",
      reportPackagingIssue: "パッケージの問題を報告",
      buildProvenanceCi: "ビルド履歴・CIログ",
      installs30dChip: (formatted) => `${formatted} 導入 / 30日`,
      installsLast30Days: (count) => `過去30日間に ${count.toLocaleString()} 件インストール`,
      retina: "Retina",
      zoom: "拡大",
      moreBy: (name) => `${name} のほかのアプリ`,
      viewAllBy: "パブリッシャーを見る →",
      similarApps: "関連アプリ",
      browseCatalog: "カタログ全体を見る →",
      includesAppsChip: (count) => `${count}本のアプリを収録`,
      includedAppsTitle: "収録アプリ",
      includedAppsSubtitle: (name, count) =>
        `${name} をインストールすると、以下の ${count} 本のアプリがランチャーに追加されます。`,
      bundleCountBadge: (count) => `${count}アプリ`,
    },
    publishersPage: {
      title: "パブリッシャー",
      lead: "Flatportでアプリを公開している独立開発者、オープンソースチーム、企業の一覧です。",
      appCount: (count) => `${count}本のアプリ`,
      backToPublishers: "すべてのパブリッシャー",
      appsBy: (name) => `${name} のアプリ`,
      website: "公式サイト",
      installAllButton: (count) => `${count}本すべて導入`,
      installAllDialogTitle: (count, name) => `${name} の全${count}アプリをインストール`,
      installAllDialogSubtitle: (count, name) =>
        `ターミナルで以下のコマンドを実行すると、${name} の全${count}アプリをまとめて導入できます。`,
      installAllCommandLabel: (count) => `インストールコマンド（${count}本）`,
    },
    tiersPage: {
      title: "信頼レベル",
      lead: "FlatportのアプリはすべてLinux実機で検証され、動作の快適さと必要な権限が一目で分かる3つのレベルに分類されています。",
      currentlyCount: (count, tier) => `現在 ${count} 本が ${tier}`,
      goldIntro: "最も厳格なプライバシー保護のもと、そのまま快適に使えます。",
      goldBody: "GoldアプリはネイティブWaylandと高精細HiDPIに対応し、追加のフォルダ・キーリング・デバイス権限を一切必要としません。",
      goldBullets: [
        "Linux実機でネイティブWayland動作を検証済み。",
        "厳格なサンドボックス：承認したファイル選択ダイアログ経由のみアクセス。",
        "内蔵アップデータを無効化し、Flatpakで安全かつ一貫して更新。",
      ],
      silverIntro: "ネイティブに動作し、必要な最小限の権限のみを明示しています。",
      silverBody: "SilverアプリはGoldと同様にネイティブ動作しつつ、キーリングや特定フォルダ、カメラなど限定的な権限を明示的に使用します。",
      silverBullets: [
        "Linux実機でネイティブWayland動作を検証済み。",
        "追加権限はすべてFlatportが審査し、アプリ詳細で分かりやすく説明。",
        "より厳格なポータルに対応し次第、自動でGoldへ昇格。",
      ],
      compatIntro: "互換モードで安定動作することを実機で確認済みです。",
      compatBody: "Compatibleアプリは、開発元がネイティブWaylandに未対応のためXWaylandや専用ハードウェアアクセスを使用します。",
      compatBullets: [
        "Flatpakでのクリーンな導入と起動を確認済み。",
        "小数倍率スケーリング等でネイティブアプリと一部挙動が異なる場合があります。",
      ],
      baselineEyebrow: "全アプリ共通",
      baselineHeading: "すべてのレベルで守られる安全基準",
      baselineSubtitle: "Gold・Silver・Compatibleのいずれを付与する前にも、すべてのパッケージが自動セキュリティ検査を通過しています。",
      baselineItems: [
        {
          title: "標準でサンドボックス隔離",
          desc: "アプリはコンテナ内に隔離され、ホスト側コマンドの実行やホームフォルダ全体の閲覧はできません。",
        },
        {
          title: "二重の暗号署名",
          desc: "すべてのリリースと更新を2つの鍵で署名・ハッシュ検証。未検証のスタブ導入は行いません。",
        },
        {
          title: "統一された更新管理",
          desc: "内蔵アップデータを無効化し、すべてのアプリをFlatpakで安全に最新状態へ保ちます。",
        },
        {
          title: "Linux実機での検証",
          desc: "すべてのレベルは実機デスクトップでの検証記録に基づいて付与しています。",
        },
      ],
      browseAll: (count) => `全 ${count} 本のアプリを見る`,
    },
    setupPage: {
      title: "Flatportをセットアップ",
      lead: (count) =>
        `Flatportは標準の署名付きFlatpakリポジトリです。一度追加するだけで、Flathubと併用して${count}本の検証済みアプリを導入・更新できます。`,
      step1Title: "Flatportリポジトリを追加",
      step1BodyPrefix: "ターミナルで以下のコマンドを実行するか、",
      step1BodySuffix: " をダウンロードしてソフトウェアセンターで開いてください。",
      step1CmdLabel: "リモートリポジトリを追加",
      downloadManifest: "repo.flatpakrepo をダウンロード",
      step2Title: "アプリの導入と更新",
      step2Body: "App IDを指定して導入すれば、通常のFlatpak更新で署名済みアップデートが自動で届きます。",
      step2ExampleLabel: "例：Helium Browserをインストール",
      step2UpdateLabel: "すべてのアプリを更新",
      endpointsTitle: "エンドポイントとデュアルGPG署名",
      endpointsBodyPrefix: "Flatportのすべてのコミットとメタデータは、無停止で鍵を更新できるよう2つの独立したRSA-4096鍵で署名されています。両方の公開鍵は以下に同梱されています：",
      endpointsBodySuffix: "",
      ostreeRemote: "OSTreeリモート:",
      repoManifest: "リポジトリ定義:",
      catalogJson: "カタログJSON:",
      signingKey1: "署名鍵 1:",
      signingKey2: "署名鍵 2:",
    },
  },
  "zh-Hans": {
    nav: {
      catalog: "应用目录",
      publishers: "发布者",
      tiers: "认证等级",
      setup: "安装指南",
      addRepo: "添加软件源",
      themeLabel: "切换主题",
      languageLabel: "语言",
    },
    footer: {
      tagline: "精选且经真机实测的 Flatpak 应用目录 · 双密钥 GPG 签名",
    },
    home: {
      eyebrow: "Flatpak 软件源 · 双密钥 GPG 签名",
      titleLead: "精选 Linux 桌面应用，",
      titleAccent: "真机实测验证。",
      subtitle:
        "原生 Flatpak 打包，具备严格沙盒隔离、Wayland 原生适配、ARM64 支持，以及清晰透明的金牌、银牌与兼容三级认证。",
      addRepoCta: "添加 Flatport 软件源",
      howTiersWork: "了解认证等级",
      terminalSetup: "终端安装",
      verifiedApps: "款已验证应用",
      searchPlaceholder: "搜索应用、发布者或 App ID…",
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
      recentlyUpdatedSubtitle: "Flatport 最新实测发布的版本",
      recentlyUpdatedAction: "按更新时间看",
      showing: (shown, total) => `显示 ${shown} / ${total} 款应用`,
      resetFilters: "重置筛选",
      emptyTitle: "未找到匹配的应用。",
      emptySubtitle: "试试清除搜索关键词或切换其他筛选条件。",
    },
    tiers: {
      gold: {label: "金牌", summary: "开箱即用，采用最高级别的隐私隔离。"},
      silver: {label: "银牌", summary: "原生运行，仅申请经审核的必要系统权限。"},
      compatible: {label: "兼容", summary: "已在兼容模式下通过真机稳定性测试。"},
      pending: {label: "待验证", summary: "已完成打包，正在等待真机测试。"},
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
      "secret-service-keyring": "在系统钥匙串中加密保存登录凭据",
      "documents-folder-access": "访问你的文档文件夹",
      "pictures-folder-access": "访问你的图片文件夹",
      "videos-folder-access": "访问你的视频文件夹",
      "music-folder-access": "访问你的音乐文件夹",
      "media-folders-access": "访问你的媒体文件夹（文档、图片、视频、音乐）",
      "direct-camera-v4l2": "直接访问摄像头（待上游适配摄像头 Portal 后收紧）",
      "usb-license-dongle": "访问 USB 硬件加密狗",
      "xwayland-required": "通过 X11 兼容模式运行（上游暂未支持原生 Wayland）",
      "proprietary-extra-data": "安装时拉取官方发行包并校验 SHA-256 哈希",
      "gpu-hardware-access": "直接访问 GPU 硬件用于图形加速或本地计算",
    },
    disclosureDetails: {
      "secret-service-keyring": {
        title: "系统钥匙串",
        reason: "将登录会话与令牌加密保存在桌面钥匙串中，避免明文存储。",
      },
      "documents-folder-access": {
        title: "文档文件夹",
        reason: "用于在“文档”文件夹中直接打开、保存和整理项目文件。",
      },
      "pictures-folder-access": {
        title: "图片文件夹",
        reason: "用于直接从“图片”文件夹浏览、导入和导出图像。",
      },
      "videos-folder-access": {
        title: "视频文件夹",
        reason: "用于在“视频”文件夹中直接打开和导出视频文件。",
      },
      "music-folder-access": {
        title: "音乐文件夹",
        reason: "用于扫描和播放保存在“音乐”文件夹中的本地音频库。",
      },
      "media-folders-access": {
        title: "媒体文件夹",
        reason: "用于在文档、图片、视频和音乐文件夹中导入和保存素材。",
      },
      "direct-camera-v4l2": {
        title: "摄像头访问",
        reason: "在上游适配标准桌面摄像头 Portal 前，用于视频通话和画面采集。",
      },
      "usb-license-dongle": {
        title: "USB 硬件加密狗",
        reason: "检测通过 USB 连接的物理许可密钥，以解锁专业功能。",
      },
      "xwayland-required": {
        title: "X11 兼容显示",
        reason: "因上游暂未原生支持 Wayland，通过 XWayland 兼容层显示窗口。",
      },
      "proprietary-extra-data": {
        title: "官方校验下载",
        reason: "遵循软件许可要求，在安装时拉取官方发行包并校验 SHA-256 哈希。",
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
      emptyTitle: "未找到相关结果",
      emptySubtitle: "试试其他名称、分类或 App ID。",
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
        `将官方 Flatport 徽章添加到 ${name} 的 README 或官网。`,
      previewLabel: "预览",
      lightSurface: "浅色背景",
      darkSurface: "深色背景",
      markdownLabel: "Markdown（GitHub README）",
      htmlLabel: "HTML",
    },
    app: {
      backToCatalog: "返回目录",
      by: "开发者：",
      installApp: "安装",
      installViaTerminal: "终端安装",
      moreInstallOptions: "更多安装选项",
      copyInstallCommand: "复制安装命令",
      copyRunCommand: "复制启动命令",
      copyAppId: "复制 App ID",
      terminalInstructions: "终端安装说明…",
      copiedInstallCommand: "已复制安装命令",
      copiedRunCommand: "已复制启动命令",
      copiedAppId: "已复制 App ID",
      userInstallToggleLabel: "仅当前用户 (--user)",
      userInstallToggleHint: "仅安装到当前账户，无需管理员权限。",
      firstTimeRemoteDrawer: "首次使用？添加 Flatport 软件源",
      terminalDialogTitle: (name) => `在终端中安装 ${name}`,
      terminalDialogSubtitle:
        "在终端中运行以下命令，即可直接从 Flatport 软件源安装。",
      terminalDialogRemoteNote: "尚未添加 Flatport 软件源？",
      whyFlatportTitle: "Flatport 版本的优势",
      developerApproved: "开发者认可",
      developerApprovedTrust: "已获官方开发者认可",
      viewApprovalProof: "查看证明",
      installLabel: "通过 Flatpak 安装（添加 Flatport 软件源后）",
      addRepoBtn: "添加 Flatport 源",
      setupGuideBtn: "安装指南",
      about: (name) => `关于 ${name}`,
      releaseNotes: "更新日志",
      showOlderReleases: (n) => `查看 ${n} 个历史版本`,
      hideOlderReleases: "收起历史版本",
      trustTitle: "信任与安全",
      hardwareTested: "已通过 Flatport 真机测试",
      nativeWayland: "原生支持 Wayland",
      x11Compat: "通过 X11 兼容模式运行",
      strictSandbox: "最高级别隐私沙盒（无额外系统权限）",
      disclosedSandbox: "已审核沙盒，仅含下方列明权限",
      worksOffline: "支持离线",
      worksOfflineTrust: "支持离线 — 沙盒未授予网络访问权限",
      provenanceTrust: {
        source: "由公开源码经透明 CI 自动构建",
        repackaged: "基于官方发行版由 Flatport 打包并签名",
        "extra-data": "安装时拉取官方发行包并校验 SHA-256 哈希",
      },
      reviewedPermissions: "已审核的权限",
      learnTiers: "了解金牌、银牌与兼容等级 →",
      packageDetails: "软件包详情",
      appId: "应用 ID",
      packaging: "分发方式",
      packagingVendor: "官方校验下载",
      packagingHosted: "Flatport 托管",
      provenance: "构建来源",
      provenanceLabel: {
        source: "源码构建",
        repackaged: "官方发行版",
        "extra-data": "官方发行包 (SHA-256)",
      },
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
      license: "许可证",
      proprietary: "专有软件",
      viewLicense: "查看许可证",
      licenseModalTitle: (name) => `${name} 许可证`,
      proprietaryNotice:
        "此应用为专有软件，按开发商官方许可协议分发，源代码未以开源协议开放修改或再分发。",
      openVendorTerms: "查看官方许可协议",
      spdxReference: "查看完整 SPDX 许可文本",
      close: "关闭",
      projectWebsite: "官方网站",
      reportIssue: "反馈问题",
      viewManifest: "在 GitHub 查看清单",
      reportPackagingIssue: "反馈打包问题",
      buildProvenanceCi: "构建记录与 CI 日志",
      installs30dChip: (formatted) => `${formatted} 次安装 / 30天`,
      installsLast30Days: (count) => `近 30 天安装 ${count.toLocaleString()} 次`,
      retina: "高清",
      zoom: "查看大图",
      moreBy: (name) => `${name} 的更多应用`,
      viewAllBy: "查看发布者 →",
      similarApps: "相似应用",
      browseCatalog: "浏览完整目录 →",
      includesAppsChip: (count) => `包含 ${count} 款应用`,
      includedAppsTitle: "包含的应用",
      includedAppsSubtitle: (name, count) =>
        `安装 ${name} 后，会将以下 ${count} 款应用添加到你的应用启动器。`,
      bundleCountBadge: (count) => `${count} 款应用`,
    },
    publishersPage: {
      title: "发布者",
      lead: "探索 Flatport 应用背后的独立开发者、开源社区与软件团队。",
      appCount: (count) => `${count} 款应用`,
      backToPublishers: "所有发布者",
      appsBy: (name) => `${name} 的应用`,
      website: "发布者官网",
      installAllButton: (count) => `全部安装 (${count})`,
      installAllDialogTitle: (count, name) => `安装 ${name} 的全部 ${count} 款应用`,
      installAllDialogSubtitle: (count, name) =>
        `在终端中运行以下命令，即可一次性从 Flatport 安装 ${name} 的全部 ${count} 款应用。`,
      installAllCommandLabel: (count) => `安装命令（共 ${count} 款应用）`,
    },
    tiersPage: {
      title: "认证等级",
      lead: "Flatport 上的每款应用都经过真机实测并清晰分级，让你在安装前就能一眼看清它的运行表现与所需权限。",
      currentlyCount: (count, tier) => `当前 ${count} 款${tier}应用`,
      goldIntro: "开箱即用，采用最高级别的隐私隔离。",
      goldBody: "金牌应用在现代 Linux 桌面上原生运行，高分屏显示清晰，且无需额外目录、钥匙串或设备权限。",
      goldBullets: [
        "已在原生 Wayland 真机环境完成实测。",
        "严格沙盒：仅通过你确认的系统文件选择器访问文件。",
        "禁用应用内置更新器，通过 Flatpak 统一安全更新。",
      ],
      silverIntro: "原生运行，仅申请经审核的必要系统权限。",
      silverBody: "银牌应用同样原生运行，但会按需申请少量明确范围的权限，例如系统钥匙串、文档目录或直接访问摄像头。",
      silverBullets: [
        "已在原生 Wayland 真机环境完成实测。",
        "每项额外权限均经审核，并在应用页用通俗语言说明。",
        "待上游适配更严格的 Portal 后，将自动升级为金牌。",
      ],
      compatIntro: "已在兼容模式下通过真机稳定性测试。",
      compatBody: "兼容应用因上游暂未提供原生 Wayland 支持，需要借助 XWayland 兼容层或专用硬件访问运行。",
      compatBullets: [
        "已确认可通过 Flatpak 正常安装与启动。",
        "分数缩放或剪贴板行为可能与原生应用略有差异。",
      ],
      baselineEyebrow: "全站标配",
      baselineHeading: "覆盖所有等级的安全底线",
      baselineSubtitle: "在获得金牌、银牌或兼容徽章前，每款软件包都必须通过我们的自动化安全与打包检查。",
      baselineItems: [
        {
          title: "默认沙盒隔离",
          desc: "应用运行在独立容器中，无法执行宿主机命令，也无法擅自读取你的主目录。",
        },
        {
          title: "双重加密签名",
          desc: "每次发布与更新均采用双密钥签名并校验哈希，绝不使用未经验证的在线安装壳。",
        },
        {
          title: "统一干净的更新",
          desc: "禁用各应用内置更新器，所有软件通过 Flatpak 统一获取更新。",
        },
        {
          title: "真实硬件实测",
          desc: "每个认证等级均基于真实 Linux 桌面上的启动与运行记录。",
        },
      ],
      browseAll: (count) => `浏览全部 ${count} 款应用`,
    },
    setupPage: {
      title: "安装 Flatport",
      lead: (count) =>
        `Flatport 是标准的签名 Flatpak 软件源。只需添加一次，即可与 Flathub 并行安装和更新全部 ${count} 款已验证应用。`,
      step1Title: "添加 Flatport 软件源",
      step1BodyPrefix: "在终端运行以下命令，或下载 ",
      step1BodySuffix: " 并用软件中心打开。",
      step1CmdLabel: "添加软件源",
      downloadManifest: "下载 repo.flatpakrepo",
      step2Title: "安装并保持应用最新",
      step2Body: "通过应用 ID 安装任意应用，之后即可随常规 Flatpak 更新自动获取签名更新。",
      step2ExampleLabel: "示例：安装 Helium 浏览器",
      step2UpdateLabel: "更新所有已安装应用",
      endpointsTitle: "仓库地址与双密钥 GPG 签名",
      endpointsBodyPrefix: "Flatport 上的所有提交与元数据均使用两枚独立 RSA-4096 密钥签名，支持零停机轮换。两枚公钥已内嵌于 ",
      endpointsBodySuffix: " 中。",
      ostreeRemote: "OSTree 地址：",
      repoManifest: "软件源清单：",
      catalogJson: "目录 JSON：",
      signingKey1: "签名密钥 1：",
      signingKey2: "签名密钥 2：",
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
