import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Dice5,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderOpen,
  Languages,
  Images,
  Save,
} from "lucide-react";
import { t, useLanguagePreference, setLocale } from "@/i18n";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";

export function InspectorSection({
  title,
  summary,
  action,
  children,
  defaultOpen = false,
  nested = false,
}: {
  title: string;
  summary?: string;
  action?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  nested?: boolean;
}) {
  const Heading = nested ? "h4" : "h3";
  const heading = (
    <Heading>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="section-disclosure">
          <ChevronRight size={13} aria-hidden="true" />
          {title}
          {summary && (
            <span className="section-summary" title={summary}>
              {summary}
            </span>
          )}
        </Button>
      </CollapsibleTrigger>
    </Heading>
  );
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      className={nested ? "inspector-subsection" : "inspector-section"}
    >
      {action ? (
        <div className="section-heading-row">
          {heading}
          {action}
        </div>
      ) : (
        heading
      )}
      <CollapsibleContent className="section-content">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function FileMenu({
  onNew,
  onOpen,
  onSave,
  manageAssets,
  assetUsage,
  randomCommand,
}: {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  manageAssets: (opener: HTMLElement) => void;
  assetUsage: string;
  randomCommand?: {
    label: string;
    disabled: boolean;
    run: (opener: HTMLElement) => void;
  };
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusLastCommand = useRef(false);
  const saveItem = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !focusLastCommand.current) return;
    const frame = requestAnimationFrame(() => {
      focusLastCommand.current = false;
      saveItem.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          ref={trigger}
          className="gap-1 px-2"
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" && !open) {
              event.preventDefault();
              focusLastCommand.current = true;
              setOpen(true);
            }
          }}
        >
          {t("File")} <ChevronDown size={13} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className="w-56"
      >
        <DropdownMenuItem onSelect={onNew}>
          <FilePlus2 />
          {t("New project")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onOpen}>
          <FolderOpen />
          {t("Open project")}
        </DropdownMenuItem>
        {randomCommand && (
          <DropdownMenuItem
            disabled={randomCommand.disabled}
            onSelect={() => {
              if (trigger.current) randomCommand.run(trigger.current);
            }}
          >
            <Dice5 />
            <span className="truncate">{randomCommand.label}</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          aria-label={t("Manage assets")}
          onSelect={() => {
            if (trigger.current) manageAssets(trigger.current);
          }}
        >
          <Images />
          <span>
            {t("Manage assets")}
            <span className="block text-xs text-muted-foreground">
              {assetUsage}
            </span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem ref={saveItem} onSelect={onSave}>
          <Save />
          {t("Save project")}
        </DropdownMenuItem>
        <p className="px-2 pb-1 text-xs text-muted-foreground">
          {t("Save a portable copy to your device.")}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LanguageMenu() {
  const preference = useLanguagePreference();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("Language")}
          title={t("Language")}
        >
          <Languages size={17} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} collisionPadding={8}>
        <DropdownMenuRadioGroup
          aria-label={t("Language")}
          value={preference}
          onValueChange={(value) => {
            if (value === "auto" || value === "en" || value === "zh-CN")
              setLocale(value);
          }}
        >
          <DropdownMenuRadioItem value="auto">
            {t("Follow browser language")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="en" lang="en">
            English
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="zh-CN" lang="zh-CN">
            简体中文
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
