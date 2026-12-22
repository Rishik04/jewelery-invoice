import { useCompany } from "@/features/company/useCompany";
import { useCustomers } from "@/features/customer/useCustomer";
import { useInvoiceIndex } from "@/features/invoice/useInvoiceIndex";
import { useImportContacts, useSetOptOut } from "@/features/wishes/useWishes";
import { parseContactFile, toTenDigits, type ParsedContacts } from "@/lib/contacts";
import {
  Check,
  ClipboardCopy,
  Image as ImageIcon,
  Send,
  Undo2,
  Upload,
  UserX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

// ─── Config ───────────────────────────────────────────────────────────────────
const DORMANT_DAYS = 90;
const VIP_MIN_VISITS = 3;
const BROADCAST_LIST_SIZE = 250; // WhatsApp Business broadcast lists hold max 256
const DAY_MS = 86_400_000;

type Audience = "all" | "bought" | "imported" | "vip" | "dormant";
const AUDIENCES: { id: Audience; label: string; hint: string }[] = [
  { id: "all", label: "Everyone", hint: "All customers" },
  { id: "bought", label: "Bought from us", hint: "Has at least one invoice" },
  { id: "imported", label: "Imported only", hint: "Saved from phone, no invoice yet" },
  { id: "vip", label: "VIP", hint: `${VIP_MIN_VISITS}+ purchases` },
  { id: "dormant", label: "Not visited recently", hint: `Bought before, silent ${DORMANT_DAYS}+ days` },
];

const PRESETS: { label: string; text: string }[] = [
  {
    label: "Diwali",
    text: "Happy Diwali, {name}! 🪔 May this festival of lights bring prosperity and happiness to you and your family. Warm wishes from {shop}.",
  },
  {
    label: "Dhanteras",
    text: "Happy Dhanteras, {name}! ✨ Make this auspicious day special with new gold and silver. Visit {shop} to see our latest designs.",
  },
  {
    label: "Akshaya Tritiya",
    text: "Happy Akshaya Tritiya, {name}! 🌟 An auspicious day to invest in gold. Wishing you lasting prosperity. – {shop}",
  },
  {
    label: "New designs",
    text: "Namaste {name}! 💍 Our new collection has just arrived at {shop}. Come and take a look, we would love to see you.",
  },
  {
    label: "General festival",
    text: "Warm festival greetings to you and your family, {name}! – {shop}",
  },
];

const UNSUB_LINE = "\n\nReply STOP if you do not want these messages.";

// ─── Types ────────────────────────────────────────────────────────────────────
interface CustomerRow {
  _id?: string;
  customerName: string;
  customerPhone: string;
  optOut?: boolean;
}
interface Recipient {
  id?: string;
  name: string;
  phone: string; // 10 digits
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const firstName = (n: string) => n.trim().split(/\s+/)[0] || "";

const personalise = (tpl: string, name: string, shop: string) =>
  tpl
    .split("{name}").join(firstName(name) || "Sir/Madam")
    .split("{shop}").join(shop || "our jewellery store");

const waLink = (phone: string, text: string) =>
  `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

// Copy an uploaded image to the clipboard as PNG, so it can be pasted (Ctrl+V) into WhatsApp Web
const copyImageToClipboard = async (file: File) => {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  const blob: Blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"),
  );
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
};

const loadSent = (key: string): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  } catch {
    return new Set();
  }
};

const Card = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-sm">
    <h2 className="text-base font-semibold text-slate-900">{title}</h2>
    {sub && <p className="text-xs text-gray-500 mb-4">{sub}</p>}
    {children}
  </section>
);

// ─── Page ─────────────────────────────────────────────────────────────────────
const SendWishesPage = () => {
  const { data: company } = useCompany();
  const { data: customersRaw = [] } = useCustomers();
  const { data: invoices = [] } = useInvoiceIndex();
  const importMutation = useImportContacts();
  const optOutMutation = useSetOptOut();

  const shop: string = (company as any)?.name ?? "";
  const customers = customersRaw as unknown as CustomerRow[];

  // ── Import ──
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedContacts | null>(null);
  const [importMsg, setImportMsg] = useState("");
  const [parseError, setParseError] = useState("");

  const onFile = async (f?: File) => {
    if (!f) return;
    setImportMsg("");
    setParseError("");
    try {
      setParsed(await parseContactFile(f));
    } catch {
      setParsed(null);
      setParseError("Could not read this file. Please upload the .vcf or .csv exported from your phone.");
    }
  };

  const doImport = async () => {
    if (!parsed?.matched.length) return;
    try {
      const r = await importMutation.mutateAsync(parsed.matched);
      setImportMsg(
        `Imported ${r.imported} new customers. ${r.duplicates} were already in your list` +
          (r.invalid ? `, ${r.invalid} had invalid numbers.` : "."),
      );
      setParsed(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch {
      setImportMsg("Import failed. Please try again.");
    }
  };

  // ── Purchase stats per phone (from invoices) ──
  const stats = useMemo(() => {
    const m = new Map<string, { visits: number; last: number }>();
    for (const inv of invoices) {
      if (inv.status === "CANCELLED" || !inv.createdAt) continue;
      const p = toTenDigits(inv.customerPhone ?? "");
      if (p.length < 10) continue;
      const t = new Date(inv.createdAt).getTime();
      const cur = m.get(p) ?? { visits: 0, last: 0 };
      m.set(p, { visits: cur.visits + 1, last: Math.max(cur.last, t) });
    }
    return m;
  }, [invoices]);

  // ── Audience ──
  const [audience, setAudience] = useState<Audience>("all");

  const { recipients, optedOut } = useMemo(() => {
    const now = Date.now();
    const seen = new Set<string>();
    const rec: Recipient[] = [];
    const out: Recipient[] = [];
    for (const c of customers) {
      const phone = toTenDigits(c.customerPhone ?? "");
      if (phone.length < 10 || seen.has(phone)) continue;
      seen.add(phone);
      const r: Recipient = { id: c._id, name: c.customerName ?? "", phone };
      if (c.optOut) {
        out.push(r);
        continue;
      }
      const s = stats.get(phone);
      const ok =
        audience === "all" ||
        (audience === "bought" && !!s) ||
        (audience === "imported" && !s) ||
        (audience === "vip" && !!s && s.visits >= VIP_MIN_VISITS) ||
        (audience === "dormant" && !!s && (now - s.last) / DAY_MS > DORMANT_DAYS);
      if (ok) rec.push(r);
    }
    return { recipients: rec, optedOut: out };
  }, [customers, stats, audience]);

  // ── Message ──
  const [campaign, setCampaign] = useState("");
  const [template, setTemplate] = useState(PRESETS[0].text);
  const [addUnsub, setAddUnsub] = useState(true);
  const finalTemplate = template + (addUnsub ? UNSUB_LINE : "");
  const sample = recipients[0];

  // ── Creative image ──
  const [image, setImage] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [copyMsg, setCopyMsg] = useState("");
  useEffect(() => {
    if (!image) return setImageUrl("");
    const u = URL.createObjectURL(image);
    setImageUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [image]);

  const onCopyImage = async () => {
    if (!image) return;
    try {
      await copyImageToClipboard(image);
      setCopyMsg("Image copied. Paste it into the chat with Ctrl+V (WhatsApp Web) before pressing send.");
    } catch {
      setCopyMsg("Your browser blocked copying. Attach the image manually from your gallery or files.");
    }
  };

  // ── Send queue (remembers who was already sent, per campaign name) ──
  const sentKey = `wishes:sent:${campaign.trim().toLowerCase() || "untitled"}`;
  const [sent, setSent] = useState<Set<string>>(() => loadSent(sentKey));
  useEffect(() => setSent(loadSent(sentKey)), [sentKey]);

  const markSent = (phone: string) =>
    setSent((prev) => {
      const next = new Set(prev).add(phone);
      localStorage.setItem(sentKey, JSON.stringify([...next]));
      return next;
    });
  const unmarkAll = () => {
    localStorage.removeItem(sentKey);
    setSent(new Set());
  };

  const send = (r: Recipient) => {
    window.open(waLink(r.phone, personalise(finalTemplate, r.name, shop)), "_blank", "noopener");
    markSent(r.phone);
  };
  const pending = recipients.filter((r) => !sent.has(r.phone));
  const sentCount = recipients.length - pending.length;

  const [visible, setVisible] = useState(50);
  useEffect(() => setVisible(50), [audience]);

  // ── Broadcast helper ──
  const chunks = useMemo(() => {
    const out: Recipient[][] = [];
    for (let i = 0; i < recipients.length; i += BROADCAST_LIST_SIZE)
      out.push(recipients.slice(i, i + BROADCAST_LIST_SIZE));
    return out;
  }, [recipients]);
  const [copiedChunk, setCopiedChunk] = useState<number | null>(null);
  const copyChunk = async (i: number) => {
    await navigator.clipboard.writeText(chunks[i].map((r) => `${r.name || "-"}\t${r.phone}`).join("\n"));
    setCopiedChunk(i);
    setTimeout(() => setCopiedChunk(null), 2000);
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Send Wishes</h1>
          <p className="text-sm text-gray-500">
            Send festival greetings and new-design creatives to your customers from one place.
          </p>
        </div>

        {/* 1 ── Import */}
        <Card
          title="1. Import customers from your phone"
          sub='Only contacts saved with the name starting "CUST", "cust" or "Customer" are imported. Family and vendors are skipped.'
        >
          <div className="text-xs text-gray-500 space-y-1 mb-4">
            <p><b>Android:</b> Google Contacts → Export → Google CSV (or vCard).</p>
            <p><b>iPhone:</b> iCloud.com → Contacts → select all → Export vCard.</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".vcf,.csv,text/vcard,text/csv"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            <Upload size={16} /> Choose contacts file
          </button>

          {parseError && <p className="mt-3 text-sm text-red-500">{parseError}</p>}

          {parsed && (
            <div className="mt-4 rounded-2xl bg-indigo-50 p-4 text-sm">
              <p className="font-semibold text-gray-800">
                Found {parsed.matched.length} customers out of {parsed.total} contacts
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {parsed.skipped} skipped (no CUST prefix){parsed.invalid > 0 && `, ${parsed.invalid} had no valid mobile number`}
              </p>
              {parsed.matched.length > 0 && (
                <ul className="mt-3 text-xs text-gray-600 grid sm:grid-cols-2 gap-x-6 gap-y-0.5">
                  {parsed.matched.slice(0, 6).map((c) => (
                    <li key={c.phone}>{c.name || "(no name)"} · {c.phone}</li>
                  ))}
                  {parsed.matched.length > 6 && <li>…and {parsed.matched.length - 6} more</li>}
                </ul>
              )}
              <button
                disabled={!parsed.matched.length || importMutation.isPending}
                onClick={doImport}
                className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {importMutation.isPending ? "Importing…" : `Import ${parsed.matched.length} customers`}
              </button>
            </div>
          )}
          {importMsg && <p className="mt-3 text-sm text-emerald-700">{importMsg}</p>}
        </Card>

        {/* 2 ── Compose */}
        <Card title="2. Write your wish" sub="Use {name} for the customer's first name and {shop} for your shop name.">
          <div className="flex flex-wrap gap-2 mb-3">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => setTemplate(p.text)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                  template === p.text ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <textarea
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={4}
            className="w-full rounded-xl border border-gray-200 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
            <input type="checkbox" checked={addUnsub} onChange={(e) => setAddUnsub(e.target.checked)} />
            Add "Reply STOP" line (recommended)
          </label>

          {sample && (
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Preview for {sample.name || sample.phone}</p>
              <div className="rounded-2xl rounded-tl-sm bg-emerald-50 border border-emerald-100 p-3 text-sm whitespace-pre-wrap text-gray-800">
                {personalise(finalTemplate, sample.name, shop)}
              </div>
            </div>
          )}

          <div className="mt-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2">Creative image (optional)</p>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 cursor-pointer hover:border-indigo-400">
              <ImageIcon size={16} /> {image ? "Change image" : "Upload image"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => setImage(e.target.files?.[0] ?? null)} />
            </label>
            {imageUrl && (
              <div className="mt-3 flex items-start gap-4">
                <img src={imageUrl} alt="creative" className="h-32 rounded-xl border border-gray-100 object-cover" />
                <div className="text-xs text-gray-500 space-y-2">
                  <button onClick={onCopyImage} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-medium hover:bg-indigo-100">
                    <ClipboardCopy size={14} /> Copy image
                  </button>
                  {copyMsg && <p className="max-w-xs">{copyMsg}</p>}
                </div>
              </div>
            )}
            <p className="mt-2 text-xs text-gray-400">
              WhatsApp links can only carry text. For each customer, paste the copied image (WhatsApp Web) or attach it from your gallery (phone) before pressing send.
            </p>
          </div>
        </Card>

        {/* 3 ── Audience + queue */}
        <Card title="3. Choose who gets it and send">
          <div className="flex flex-wrap gap-2 mb-4">
            {AUDIENCES.map((a) => (
              <button
                key={a.id}
                onClick={() => setAudience(a.id)}
                title={a.hint}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                  audience === a.id ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300"
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-4 mb-4">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Campaign name</label>
              <input
                value={campaign}
                onChange={(e) => setCampaign(e.target.value)}
                placeholder="e.g. Diwali 2026"
                className="block mt-1 rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
            <p className="text-sm text-gray-600 pb-2">
              <b>{recipients.length}</b> recipients · <b>{sentCount}</b> sent · <b>{pending.length}</b> left
              {optedOut.length > 0 && <span className="text-gray-400"> · {optedOut.length} opted out (excluded)</span>}
            </p>
          </div>
          <p className="text-xs text-gray-400 -mt-2 mb-4">
            Give each campaign its own name. The app remembers who you already sent to, so you can stop and continue later.
          </p>

          <div className="flex flex-wrap gap-3 mb-4">
            <button
              disabled={!pending.length}
              onClick={() => send(pending[0])}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send size={16} /> Send to next ({pending[0]?.name || pending[0]?.phone || "—"})
            </button>
            {sentCount > 0 && (
              <button onClick={unmarkAll} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs text-gray-600 hover:bg-gray-50">
                <Undo2 size={14} /> Reset this campaign
              </button>
            )}
          </div>

          <div className="divide-y divide-gray-50">
            {recipients.slice(0, visible).map((r) => {
              const done = sent.has(r.phone);
              return (
                <div key={r.phone} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{r.name || "—"}</p>
                    <p className="text-xs text-gray-400">{r.phone}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.id && (
                      <button
                        title="Customer asked to stop messages"
                        onClick={() => optOutMutation.mutate({ id: r.id!, optOut: true })}
                        className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <UserX size={15} />
                      </button>
                    )}
                    <button
                      onClick={() => send(r)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        done ? "bg-gray-100 text-gray-500" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      {done ? <><Check size={13} /> Sent · resend</> : <><Send size={13} /> Send</>}
                    </button>
                  </div>
                </div>
              );
            })}
            {recipients.length === 0 && (
              <p className="py-8 text-center text-sm text-gray-400">No customers in this group yet. Import your contacts above.</p>
            )}
          </div>
          {recipients.length > visible && (
            <button onClick={() => setVisible((v) => v + 100)} className="mt-3 text-sm text-indigo-600 font-medium">
              Show more ({recipients.length - visible} remaining)
            </button>
          )}

          {optedOut.length > 0 && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer text-gray-500">Opted-out customers ({optedOut.length})</summary>
              <ul className="mt-2 space-y-1">
                {optedOut.map((r) => (
                  <li key={r.phone} className="flex items-center justify-between text-xs text-gray-600">
                    <span>{r.name || "—"} · {r.phone}</span>
                    {r.id && (
                      <button onClick={() => optOutMutation.mutate({ id: r.id!, optOut: false })} className="text-indigo-600 font-medium">
                        Undo
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </Card>

        {/* 4 ── Broadcast helper */}
        {chunks.length > 0 && (
          <Card
            title="Using WhatsApp Business broadcast lists instead?"
            sub={`A broadcast list holds up to 256 contacts, so this group is split into ${chunks.length} list${chunks.length > 1 ? "s" : ""} of ${BROADCAST_LIST_SIZE} or fewer. Only customers who saved your shop number will receive it.`}
          >
            <div className="flex flex-wrap gap-2">
              {chunks.map((c, i) => (
                <button
                  key={i}
                  onClick={() => copyChunk(i)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  {copiedChunk === i ? <Check size={14} className="text-emerald-600" /> : <ClipboardCopy size={14} />}
                  List {i + 1} · {c.length} contacts
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-gray-400">
              Copies names and numbers so you can tick the same people when you create each broadcast list in the WhatsApp Business app.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
};

export default SendWishesPage;
