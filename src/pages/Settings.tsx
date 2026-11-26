import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  useSaveSettings,
  useSettings,
  type SiteSettings,
} from "@/lib/content";

// ============================================================
// SETTINGS (stage 21) — the system edits: contact details and
// social links the site shows everywhere (footer, Careers page,
// WhatsApp buttons), home page copy, and the announcement bar.
// One form, one Save — a single upsert of all twenty-two keys
// into public.site_settings.
// ============================================================

/** Keys that must be a full link ("#" hides the icon). */
const URL_KEYS = [
  "contact_whatsapp_url",
  "social_youtube",
  "social_tiktok",
  "social_instagram",
  "social_facebook",
  "social_whatsapp",
] as const;

/** The five footer icons, in display order. */
const SOCIAL_FIELDS: { key: keyof SiteSettings; label: string }[] = [
  { key: "social_youtube", label: "YouTube" },
  { key: "social_tiktok", label: "TikTok" },
  { key: "social_instagram", label: "Instagram" },
  { key: "social_facebook", label: "Facebook" },
  { key: "social_whatsapp", label: "WhatsApp" },
];

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label className="mb-1.5 block text-xs font-normal text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
      {error ? (
        <p className="mt-1 text-[11px] font-medium text-destructive">{error}</p>
      ) : null}
    </div>
  );
}

export default function Settings() {
  const settings = useSettings();
  const save = useSaveSettings();

  // null = no edits yet, so the inputs keep tracking live CMS data;
  // the first keystroke snapshots the values into local state.
  const [form, setForm] = useState<SiteSettings | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const effective = form ?? settings;
  // Anything typed (or a save still settling) shows the pill — a toggle
  // is never mistaken for an applied change.
  const dirty = JSON.stringify(effective) !== JSON.stringify(settings);

  const update = (patch: Partial<SiteSettings>) =>
    setForm((current) => ({ ...(current ?? effective), ...patch }));

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const next: Record<string, string> = {};
    if (!effective.contact_phone.trim()) {
      next.contact_phone = "Required — the footer and Careers page show this.";
    }
    if (!effective.contact_email.trim()) {
      next.contact_email = "Required — the footer shows this.";
    } else if (!effective.contact_email.includes("@")) {
      next.contact_email = "That doesn't look like an email address.";
    }
    if (!effective.contact_address.trim()) {
      next.contact_address = "Required — the footer shows this.";
    }
    if (!effective.home_hero_title.trim()) {
      next.home_hero_title = "Required — the home hero shows this.";
    }
    if (!effective.home_cta_title.trim()) {
      next.home_cta_title = "Required — the closing card shows this.";
    }
    if (
      !effective.home_promise_lines
        .split("\n")
        .some((line) => line.trim())
    ) {
      next.home_promise_lines =
        "At least one beat — each line lights up in the pinned scene.";
    }
    if (
      effective.announcement_enabled === "true" &&
      !effective.announcement_text.trim()
    ) {
      next.announcement_text = "Write the message, or turn the bar off.";
    }
    const announcementLink = effective.announcement_link.trim();
    if (
      announcementLink &&
      announcementLink !== "#" &&
      !announcementLink.startsWith("/") &&
      !/^https?:\/\/.+/i.test(announcementLink)
    ) {
      next.announcement_link =
        "Use a page path (/services) or a full https:// link.";
    }
    for (const key of URL_KEYS) {
      const value = effective[key].trim();
      if (value && value !== "#" && !/^https?:\/\/.+/i.test(value)) {
        next[key] = "Use a full link (https://…) or # to hide it.";
      }
    }

    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error("Check the highlighted fields.");
      return;
    }

    const payload = { ...effective };
    save.mutate(payload, {
      onSuccess: () => {
        // Snapshot the saved values so the inputs don't flash back
        // to the pre-save rows while the refetch is in flight.
        setForm(payload);
        toast.success("Settings saved.");
      },
    });
  };

  return (
    // Viewport-fit: title and Save stay pinned in the header like every
    // other page, only the list of setting cards scrolls — the page itself
    // never scrolls (no dead scroll).
    <div className="flex h-full flex-col">
      <header className="mx-auto w-full max-w-6xl shrink-0 px-5 pt-8 pb-6 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs tracking-widest-plus uppercase text-primary">
              CMS · Source of truth
            </p>
            <h1 className="font-serif-display text-3xl">Settings</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              System-wide values the site shows everywhere — contact details and
              social links.
            </p>
          </div>
          {/* Save lives in the header, top-right, exactly like the other pages. */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              form="settings-form"
              disabled={save.isPending}
              className="rounded-full"
            >
              {save.isPending ? "Saving…" : "Save settings"}
            </Button>
            {dirty ? (
              <span
                role="status"
                className="rounded-full border border-border px-3 py-1 text-[11px] font-medium text-foreground/70"
              >
                Unsaved changes — press Save settings
              </span>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Save writes all twenty-two values at once.
              </p>
            )}
          </div>
        </div>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        <form
          id="settings-form"
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-6xl space-y-6 px-5 pb-6 sm:px-8"
        >
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <p className="mb-4 text-xs tracking-widest-plus uppercase text-primary">
            1 · Contact
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Phone"
              hint="Shown in the footer and Careers page."
              error={errors.contact_phone}
            >
              <Input
                value={effective.contact_phone}
                onChange={(event) => update({ contact_phone: event.target.value })}
                placeholder="+234 704 225 1787"
              />
            </Field>
            <Field label="Email" hint="Shown in the footer." error={errors.contact_email}>
              <Input
                value={effective.contact_email}
                onChange={(event) => update({ contact_email: event.target.value })}
                placeholder="info@studio.com"
              />
            </Field>
            <Field
              label="Address"
              hint="Shown in the footer."
              error={errors.contact_address}
            >
              <Input
                value={effective.contact_address}
                onChange={(event) => update({ contact_address: event.target.value })}
                placeholder="Street, city…"
              />
            </Field>
            <Field
              label="WhatsApp link"
              hint="Every WhatsApp button opens this."
              error={errors.contact_whatsapp_url}
            >
              <Input
                value={effective.contact_whatsapp_url}
                onChange={(event) =>
                  update({ contact_whatsapp_url: event.target.value })
                }
                placeholder="https://wa.me/…"
                className="font-mono"
              />
            </Field>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <p className="mb-1 text-xs tracking-widest-plus uppercase text-primary">
            2 · Social links
          </p>
          <p className="mb-4 text-[11px] text-muted-foreground">
            The footer icons point here — use &quot;#&quot; to hide one you
            don&apos;t have yet.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {SOCIAL_FIELDS.map((field) => (
              <Field key={field.key} label={field.label} error={errors[field.key]}>
                <Input
                  value={effective[field.key]}
                  onChange={(event) => update({ [field.key]: event.target.value })}
                  placeholder="https://…"
                  className="font-mono"
                />
              </Field>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <p className="mb-1 text-xs tracking-widest-plus uppercase text-primary">
            3 · Home page copy
          </p>
          <p className="mb-4 text-[11px] text-muted-foreground">
            The home page&apos;s headlines — a blank optional field simply hides
            that line.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Hero title"
              hint="The big line over the reel."
              error={errors.home_hero_title}
            >
              <Input
                value={effective.home_hero_title}
                onChange={(event) =>
                  update({ home_hero_title: event.target.value })
                }
              />
            </Field>
            <Field label="Hero subtitle" error={errors.home_hero_sub}>
              <Input
                value={effective.home_hero_sub}
                onChange={(event) =>
                  update({ home_hero_sub: event.target.value })
                }
              />
            </Field>
            <Field
              label="Closing card title"
              hint="The “Let's make something.” line."
              error={errors.home_cta_title}
            >
              <Input
                value={effective.home_cta_title}
                onChange={(event) =>
                  update({ home_cta_title: event.target.value })
                }
              />
            </Field>
            <Field label="Closing card subtitle" error={errors.home_cta_sub}>
              <Input
                value={effective.home_cta_sub}
                onChange={(event) => update({ home_cta_sub: event.target.value })}
              />
            </Field>
            <Field
              label="Promise subtitle"
              hint="Under the pinned “We create / We build” scene."
              error={errors.home_promise_sub}
            >
              <Input
                value={effective.home_promise_sub}
                onChange={(event) =>
                  update({ home_promise_sub: event.target.value })
                }
              />
            </Field>
            <Field
              label="Section heading — work"
              error={errors.home_work_heading}
            >
              <Input
                value={effective.home_work_heading}
                onChange={(event) =>
                  update({ home_work_heading: event.target.value })
                }
              />
            </Field>
            <Field
              label="Section heading — story picker"
              error={errors.home_story_heading}
            >
              <Input
                value={effective.home_story_heading}
                onChange={(event) =>
                  update({ home_story_heading: event.target.value })
                }
              />
            </Field>
            <Field
              label="Section label — journal strip"
              error={errors.home_journal_label}
            >
              <Input
                value={effective.home_journal_label}
                onChange={(event) =>
                  update({ home_journal_label: event.target.value })
                }
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field
              label="Promise beats"
              hint="One beat per line — each line lights up in turn while the stills crossfade."
              error={errors.home_promise_lines}
            >
              <Textarea
                value={effective.home_promise_lines}
                onChange={(event) =>
                  update({ home_promise_lines: event.target.value })
                }
                rows={3}
              />
            </Field>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <p className="mb-1 text-xs tracking-widest-plus uppercase text-primary">
            4 · Announcement bar
          </p>
          <p className="mb-4 text-[11px] text-muted-foreground">
            A strip above the navbar on every page — flip the switch, write the
            line, save.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <Label
                htmlFor="announcement-enabled"
                className="text-xs font-normal text-muted-foreground"
              >
                Show the bar
              </Label>
              <Switch
                id="announcement-enabled"
                checked={effective.announcement_enabled === "true"}
                onCheckedChange={(checked) =>
                  update({
                    announcement_enabled: checked ? "true" : "false",
                  })
                }
              />
            </div>
            <Field
              label="Message"
              hint="What visitors read in the strip."
              error={errors.announcement_text}
            >
              <Input
                value={effective.announcement_text}
                onChange={(event) =>
                  update({ announcement_text: event.target.value })
                }
                placeholder="Now booking December studios"
              />
            </Field>
            <Field
              label="Link (optional)"
              hint="A page path (/services) or a full https:// link."
              error={errors.announcement_link}
            >
              <Input
                value={effective.announcement_link}
                onChange={(event) =>
                  update({ announcement_link: event.target.value })
                }
                placeholder="/studio-rental"
                className="font-mono"
              />
            </Field>
            <Field label="Effect" hint="How the line animates on the site.">
              <Select
                value={effective.announcement_effect}
                onValueChange={(value) => update({ announcement_effect: value })}
              >
                <SelectTrigger id="announcement-effect" className="w-full">
                  <SelectValue placeholder="Pick an effect" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="typewriter">
                    Typewriter — types out, then repeats
                  </SelectItem>
                  <SelectItem value="marquee">Marquee — continuous ticker</SelectItem>
                  <SelectItem value="fade">Pop — fades in once</SelectItem>
                  <SelectItem value="static">Static — no animation</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </div>

        </form>
      </div>
    </div>
  );
}
