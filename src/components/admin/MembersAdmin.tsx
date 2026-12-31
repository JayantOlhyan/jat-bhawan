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
import type { Member } from "@/lib/data/types";
import { memberSchema, type MemberFormValues } from "@/lib/schemas";
import { matchesSearch } from "@/lib/search";
import { DeleteButton, PhotoField, QuickToggle } from "./parts";

const TYPE_LABEL = { life: "Life", general: "General", founder: "Founder", honorary: "Honorary" } as const;

export function MembersAdmin() {
  const members = useLiveQuery<Member[] | null>((r) => r.members.list(), [], ["members"], null);
  const params = useSearchParams();
  const [editing, setEditing] = useState<Member | "new" | null>(params.get("new") ? "new" : null);
  const [search, setSearch] = useState("");
  if (!members) return <p className="text-ink-soft">Loading…</p>;
  const shown = members.filter((m) => matchesSearch(search, [m.name, m.nameHi, m.village, m.gotra, m.memberNo, m.phone])).sort((a, b) => a.name.localeCompare(b.name));
  const patch = (m: Member, p: Partial<Member>) => {
    const { id, ...rest } = { ...m, ...p };
    return getRepos().members.update(id, rest);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[2rem]">Members</h1>
        <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>Add member</button>
      </div>
      <p className="max-w-prose text-ink-soft">
        A tick saves at once. <strong>Listed</strong> puts the member on the public Members page; <strong>Name</strong>, <strong>Photo</strong> and <strong>Phone</strong> choose what is shown there.
      </p>
      <div className="max-w-md">
        <label htmlFor="ms" className="field-label">Search</label>
        <input id="ms" type="search" className="field" value={search} onChange={(e) => setSearch(e.target.value)} />
        <p className="mt-1 text-ink-soft" aria-live="polite">{shown.length} of {members.length}</p>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[56rem] text-left text-[0.95rem]">
          <thead className="border-b border-line bg-sand/60">
            <tr>{["Member", "Father", "Gotra, village", "Type", "Listed", "Name", "Photo", "Phone", ""].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((m) => (
              <tr key={m.id} data-person={m.name} className="border-b border-line/60">
                <td className="px-3 py-2">
                  <span className="flex items-center gap-3">
                    <Avatar name={m.name} photo={m.photo} />
                    <span>
                      <span className="font-semibold">{m.name}</span>
                      {m.nameHi && <span className="block text-ink-soft" lang="hi">{m.nameHi}</span>}
                      {m.memberNo && <span className="block text-[0.85rem] text-ink-soft">{m.memberNo}</span>}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2">{m.fatherName || "—"}</td>
                <td className="px-3 py-2">{[m.gotra, m.village].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-3 py-2">{TYPE_LABEL[m.memberType]}</td>
                <td className="px-3 py-1"><QuickToggle label={`${m.name}: listed`} checked={m.consentDisplay} onChange={(v) => patch(m, { consentDisplay: v })} /></td>
                <td className="px-3 py-1"><QuickToggle label={`${m.name}: show name`} checked={m.showName} onChange={(v) => patch(m, { showName: v })} /></td>
                <td className="px-3 py-1"><QuickToggle label={`${m.name}: show photo`} checked={m.showPhoto} onChange={(v) => patch(m, { showPhoto: v })} /></td>
                <td className="px-3 py-1"><QuickToggle label={`${m.name}: show phone`} text={m.phone ?? "—"} disabled={!m.phone} checked={!!m.phone && m.phonePublic} onChange={(v) => patch(m, { phonePublic: v })} /></td>
                <td className="px-3 py-2"><button type="button" className="btn btn-quiet min-h-9 px-3" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={editing !== null} title={editing === "new" ? "Add member" : "Edit member"} onClose={() => setEditing(null)} wide>
        {editing !== null && <MemberForm member={editing === "new" ? null : editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

const CHECKS = [
  ["consentDisplay", "List on the public Members page"],
  ["showName", "Show the name"],
  ["showPhoto", "Show the photo"],
  ["phonePublic", "Show the phone number (the member agreed)"],
] as const;

function MemberForm({ member, onDone }: { member: Member | null; onDone: () => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: member
      ? { ...member, nameHi: member.nameHi ?? "", phone: member.phone ?? "", email: member.email ?? "", validTill: member.validTill ?? "" }
      : { name: "", nameHi: "", fatherName: "", gotra: "", village: "", memberType: "general", phone: "", phonePublic: false, consentDisplay: true, showName: true, showPhoto: true, email: "", validTill: "" },
  });
  const [photo, setPhoto] = useState(member?.photo ?? "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const onSubmit = async (v: MemberFormValues) => {
    setError(null);
    const input = { ...v, nameHi: v.nameHi || undefined, phone: v.phone || undefined, photo: photo || undefined };
    try {
      if (member) await getRepos().members.update(member.id, input);
      else await getRepos().members.create(input);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Try again.");
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Name (English)" required error={errors.name?.message}>{(p) => <input {...p} {...register("name")} className="field" />}</Field>
      <Field label="Name (Hindi)" error={errors.nameHi?.message}>{(p) => <input {...p} {...register("nameHi")} lang="hi" className="field" />}</Field>
      <Field label="Father's name" error={errors.fatherName?.message}>{(p) => <input {...p} {...register("fatherName")} className="field" />}</Field>
      <Field label="Gotra" error={errors.gotra?.message}>{(p) => <input {...p} {...register("gotra")} className="field" />}</Field>
      <Field label="Village" error={errors.village?.message}>{(p) => <input {...p} {...register("village")} className="field" />}</Field>
      <Field label="Member type" required>
        {(p) => <select {...p} {...register("memberType")} className="field">{Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
      </Field>
      <Field label="Phone" error={errors.phone?.message}>{(p) => <input {...p} {...register("phone")} type="tel" className="field" />}</Field>
      <Field label="Email (never shown)" error={errors.email?.message}>{(p) => <input {...p} {...register("email")} type="email" className="field" />}</Field>
      <Field label="Valid till" hint="Empty: lifetime." error={errors.validTill?.message}>{(p) => <input {...p} {...register("validTill")} type="date" className="field" />}</Field>
      <PhotoField photo={photo} setPhoto={setPhoto} folder="members" onBusy={setUploading} />
      <fieldset className="grid gap-x-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="field-label">What the public sees</legend>
        {CHECKS.map(([k, label]) => (
          <label key={k} className="flex min-h-11 items-center gap-2"><input type="checkbox" {...register(k)} className="size-5 accent-maroon" /> {label}</label>
        ))}
      </fieldset>
      {error && <p role="alert" className="field-error sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting || uploading}>{uploading ? "Wait for the photo…" : "Save member"}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
        {member && <DeleteButton confirm={confirmDelete} setConfirm={setConfirmDelete} onDelete={async () => { await getRepos().members.remove(member.id); onDone(); }} />}
      </div>
    </form>
  );
}
