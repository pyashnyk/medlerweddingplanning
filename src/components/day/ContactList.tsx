"use client";

import { useState } from "react";
import { telLink, type Contact } from "@/lib/day/model";
import { Field, FormShell } from "./FormParts";
import { useRowForm, type Notify } from "./useSave";

export function ContactList({ contacts, notify }: { contacts: Contact[]; notify: Notify }) {
  const [open, setOpen] = useState<string | null>(null);
  const done = (text: string) => {
    setOpen(null);
    if (text) notify({ tone: "ok", text });
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>People to reach on the day. They&apos;re one tap away in the phone view.</p>
        <button className="btn btn-primary" onClick={() => setOpen("new")}>
          Add contact
        </button>
      </div>
      <ul className="mt-4 divide-y divide-cream-deep border-t border-gold bg-white">
        {open === "new" && (
          <li>
            <ContactForm contact={null} onDone={done} onCancel={() => setOpen(null)} />
          </li>
        )}
        {contacts.map((c) =>
          open === c.id ? (
            <li key={c.id}>
              <ContactForm contact={c} onDone={done} onCancel={() => setOpen(null)} />
            </li>
          ) : (
            <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 p-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="break-words font-semibold">{c.title}</p>
                <p className="break-words text-sm text-ink-soft">{[c.role, c.notes].filter(Boolean).join(" · ")}</p>
              </div>
              {c.phone && (
                <a href={telLink(c.phone)} className="flex min-h-10 items-center tabular-nums text-emerald underline underline-offset-4">
                  {c.phone}
                </a>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex min-h-10 items-center break-all text-emerald underline underline-offset-4">
                  {c.email}
                </a>
              )}
              <button
                className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
                aria-label={`Edit ${c.title}`}
                onClick={() => setOpen(c.id)}
              >
                Edit
              </button>
            </li>
          ),
        )}
        {contacts.length === 0 && open !== "new" && <li className="p-3 text-ink-soft">No contacts yet.</li>}
      </ul>
    </>
  );
}

function ContactForm({
  contact,
  onDone,
  onCancel,
}: {
  contact: Contact | null;
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  const form = useRowForm("contact", contact, { title: "", role: "", phone: "", email: "", notes: "" }, onDone);
  return (
    <FormShell form={form} isNew={!contact} onSubmit={() => form.submit()} onCancel={onCancel}>
      <Field label="Name" name="title" form={form} slots={contact?.f} required autoFocus />
      <Field label="Role" name="role" form={form} slots={contact?.f} />
      <Field label="Phone" name="phone" form={form} slots={contact?.f} type="tel" />
      <Field label="Email" name="email" form={form} slots={contact?.f} type="email" />
      <Field label="Notes" name="notes" form={form} slots={contact?.f} wide />
    </FormShell>
  );
}
