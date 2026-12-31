"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Avatar } from "@/components/people/Avatar";
import { Field } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { getRepos } from "@/lib/data";
import { useLiveQuery } from "@/lib/data/hooks";
import type { CommitteePost } from "@/lib/data/types";
import { committeeSchema, type CommitteeFormInput, type CommitteeFormValues } from "@/lib/schemas";
import { DeleteButton, PhotoField, QuickToggle } from "./parts";

/** The people on /committee: who they are, their order, and what the public sees of each. */
export function CommitteeAdmin() {
  const list = useLiveQuery<CommitteePost[] | null>((r) => r.committee.list(), [], ["committee"], null);
  const params = useSearchParams();
  const [editing, setEditing] = useState<CommitteePost | "new" | null>(params.get("new") ? "new" : null);
  if (!list) return <p className="text-ink-soft">Loading…</p>;
  const nextRank = Math.max(0, ...list.map((c) => c.postRank)) + 1;
  const patch = (c: CommitteePost, p: Partial<CommitteePost>) => {
    const { id, ...rest } = { ...c, ...p };
    return getRepos().committee.update(id, rest);
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Committee</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>Add committee member</button>
      </div>
      <p className="max-w-prose text-ink-soft">
        The people on the Committee page, in this order; the first three are the large cards. A tick saves at once. Someone whose name is off is shown by their post only.
      </p>
      {list.length === 0 && <p className="card p-4 text-ink-soft">Nobody is on the committee page yet.</p>}
      <ul className="space-y-3">
        {list.map((c) => (
          <li key={c.id} data-person={c.name} className={`card grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center ${c.visible ? "" : "opacity-60"}`}>
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={c.name} photo={c.photo} fallback="portrait" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-maroon">{c.postRank}. {c.postEn} <span lang="hi">{c.postHi}</span></p>
                <p className="font-semibold break-words">{c.name} {c.nameHi && <span lang="hi" className="font-normal text-ink-soft">{c.nameHi}</span>}</p>
                <p className="text-ink-soft">{c.phone ?? "No phone"}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4">
              <QuickToggle label={`${c.name}: on the website`} text="On website" checked={c.visible} onChange={(v) => patch(c, { visible: v })} />
              <QuickToggle label={`${c.name}: show name`} text="Name" checked={c.showName} onChange={(v) => patch(c, { showName: v })} />
              <QuickToggle label={`${c.name}: show photo`} text="Photo" checked={c.showPhoto} onChange={(v) => patch(c, { showPhoto: v })} />
              {/* A contact person is there for the number: without it, they are no contact. */}
              <QuickToggle label={`${c.name}: show phone`} text="Phone" disabled={!c.phone} checked={!!c.phone && c.phonePublic} onChange={(v) => patch(c, { phonePublic: v, ...(v ? {} : { isContact: false }) })} />
              <QuickToggle label={`${c.name}: on the home page`} text="Home page" checked={c.onHome} onChange={(v) => patch(c, { onHome: v })} />
              <QuickToggle label={`${c.name}: contact person`} text="Contact person" disabled={!c.phone || !c.phonePublic} checked={c.isContact} onChange={(v) => patch(c, { isContact: v })} />
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>Edit</button>
          </li>
        ))}
      </ul>
      <p className="max-w-prose text-ink-soft">
        <strong>Contact person:</strong> listed with the phone number on the Contact page, the home page and the footer. The first one also takes donations too large to give online.
      </p>
      <Modal open={editing !== null} title={editing === "new" ? "Add committee member" : "Edit committee member"} onClose={() => setEditing(null)} wide>
        {editing !== null && <CommitteeForm post={editing === "new" ? null : editing} nextRank={nextRank} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

const CHECKS = [
  ["visible", "On the website"],
  ["showName", "Show the name"],
  ["showPhoto", "Show the photo"],
  ["phonePublic", "Show the phone number"],
  ["onHome", "Show on the home page"],
  ["isContact", "Contact person (contact page and footer)"],
] as const;

function CommitteeForm({ post, nextRank, onDone }: { post: CommitteePost | null; nextRank: number; onDone: () => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CommitteeFormInput, unknown, CommitteeFormValues>({
    resolver: zodResolver(committeeSchema),
    defaultValues: post
      ? { ...post, nameHi: post.nameHi ?? "", phone: post.phone ?? "" }
      : { postHi: "", postEn: "", postRank: Math.min(99, nextRank), name: "", nameHi: "", fatherName: "", termLabel: "", phone: "", phonePublic: false, visible: true, showName: true, showPhoto: true, onHome: false, isContact: false },
  });
  const [photo, setPhoto] = useState(post?.photo ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const onSubmit = async (v: CommitteeFormValues) => {
    setError(null);
    const input = { ...v, nameHi: v.nameHi || undefined, phone: v.phone || undefined, photo: photo || undefined };
    try {
      if (post) await getRepos().committee.update(post.id, input);
      else await getRepos().committee.create(input);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Name (English)" required error={errors.name?.message}>{(p) => <input {...p} {...register("name")} className="field" />}</Field>
      <Field label="Name (Hindi)" error={errors.nameHi?.message}>{(p) => <input {...p} {...register("nameHi")} lang="hi" className="field" />}</Field>
      <Field label="Post (English)" required error={errors.postEn?.message}>{(p) => <input {...p} {...register("postEn")} className="field" placeholder="e.g. Joint Secretary" />}</Field>
      <Field label="Post (Hindi)" required error={errors.postHi?.message}>{(p) => <input {...p} {...register("postHi")} lang="hi" className="field" placeholder="जैसे: संयुक्त सचिव" />}</Field>
      <Field label="Phone (10 digits)" error={errors.phone?.message}>{(p) => <input {...p} {...register("phone")} type="tel" className="field" />}</Field>
      <Field label="Place in the list (1 is first)" required error={errors.postRank?.message}>{(p) => <input {...p} {...register("postRank", { valueAsNumber: true })} type="number" min={1} max={99} className="field" />}</Field>
      <Field label="Father's name" error={errors.fatherName?.message}>{(p) => <input {...p} {...register("fatherName")} className="field" />}</Field>
      <Field label="Term" error={errors.termLabel?.message}>{(p) => <input {...p} {...register("termLabel")} className="field" placeholder="e.g. 2026-29" />}</Field>
      <PhotoField photo={photo} setPhoto={setPhoto} folder="committee" onBusy={setUploading} />
      <fieldset className="grid gap-x-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="field-label">What the public sees</legend>
        {CHECKS.map(([k, label]) => (
          <label key={k} className="flex min-h-11 items-center gap-2"><input type="checkbox" {...register(k)} className="size-5 accent-maroon" /> {label}</label>
        ))}
        {errors.isContact && <p role="alert" className="field-error sm:col-span-2">{errors.isContact.message}</p>}
      </fieldset>
      {error && <p role="alert" className="field-error sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting || uploading}>{uploading ? "Wait for the photo…" : "Save"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
        {post && <DeleteButton confirm={confirmDelete} setConfirm={setConfirmDelete} onDelete={async () => { await getRepos().committee.remove(post.id); onDone(); }} />}
      </div>
    </form>
  );
}
