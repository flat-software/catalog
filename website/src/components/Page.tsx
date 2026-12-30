import {type ReactNode, useEffect} from "react";
import {useLocale} from "../lib/i18n";

interface PageProps {
  children: ReactNode;
  layout?: "catalog" | "guide" | "detail" | "directory";
}

const layouts = {
  catalog: "page-width",
  guide: "mx-auto max-w-4xl px-5 pt-10 sm:px-8 sm:pt-14",
  detail: "page-width pt-6 sm:pt-8",
  directory: "page-width pt-10 sm:pt-14",
};

export function Page({children, layout = "catalog"}: PageProps) {
  // The router hydrates the outlet separately from its shell. Keep Lingui in
  // the prerendered language until the first route's content has mounted.
  const {initializeLocale} = useLocale();
  useEffect(initializeLocale, [initializeLocale]);

  return <div className={layouts[layout]}>{children}</div>;
}
