"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { quickAddOption } from "@/app/actions/dropdowns";
import { saveKnowledge } from "@/app/actions/knowledge";
import { DocumentLink } from "@/components/document-viewer";
import { DocumentPicker } from "@/components/file-pickers";
import { SaveIcon, SpinnerIcon, XIcon } from "@/components/icons";
import { OptionPicker } from "@/components/option-picker";
import { PolicySectionsEditor, sectionErrors } from "@/components/policy-sections-editor";
import { ResultToast } from "@/components/toast";
import { btn, card, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { KnowledgeArticle, PolicySection } from "@/lib/types";

const FILES_MAX = 10;
const FILE_MAX_BYTES = 10 * 1024 * 1024;
const FILE_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.log,.zip,.jpg,.jpeg,.png,.gif,.webp,.bmp";

/** ฟอร์มเพิ่ม/แก้ไขเรื่องในคลังความรู้: เรื่อง / กลุ่มของปัญหา / อาการ / ขั้นตอนการแก้ไข / ไฟล์ที่เกี่ยวข้อง */
export function KnowledgeForm({ article, groups }: { article: KnowledgeArticle | null; groups: string[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [title, setTitle] = useState(article?.title ?? "");
  const [group, setGroup] = useState(article?.group_name ?? "");
  const [symptom, setSymptom] = useState(article?.symptom ?? "");
  const [sections, setSections] = useState<PolicySection[]>(article?.sections.length ? article.sections : [{ title: "", body: "" }]);
  const [files, setFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});
  const [pending, start] = useTransition();

  const clear = (k: string) => setErrors((x) => (x[k] ? { ...x, [k]: "" } : x));
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs font-medium text-red-500">{errors[k]}</p> : null);
  const existing = article?.files.filter((f) => !removed.includes(f.id)) ?? [];

  const save = () => {
    const e = sectionErrors(sections, t);
    if (!title.trim()) e.title = t("knowledge.validate.title");
    if (!sections.length) e.sections = t("knowledge.validate.steps");
    if (Object.keys(e).length) return setErrors(e);
    const fd = new FormData();
    fd.set("title", title.trim());
    fd.set("group_name", group.trim());
    fd.set("symptom", symptom.trim());
    sections.forEach((s, i) => {
      fd.set(`sections[${i}][title]`, s.title.trim());
      fd.set(`sections[${i}][body]`, s.body.trim());
    });
    files.forEach((f) => fd.append("files[]", f));
    removed.forEach((id) => fd.append("remove_file_ids[]", String(id)));
    start(async () => {
      const res = await saveKnowledge(article?.id ?? null, fd);
      if (res.ok && res.id) {
        router.push(`/knowledge/${res.id}?saved=1`);
        return;
      }
      setErrors(Object.fromEntries(Object.entries(res.errors ?? {}).map(([k, v]) => [k, v ?? ""])));
      setResult({ ok: false, message: res.message });
    });
  };

  return (
    <div className={`p-4 sm:p-6 ${card}`}>
      {result.message && <ResultToast result={result} />}
      <fieldset disabled={pending} className="space-y-5 disabled:opacity-60">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <label htmlFor="kb-title" className="mb-1 block text-sm font-medium">
              {t("knowledge.field.title")}
              <span className="text-red-500"> *</span>
            </label>
            <input id="kb-title" maxLength={200} value={title} onChange={(e) => (setTitle(e.target.value), clear("title"))} className={`${input} ${errors.title ? inputError : ""}`} />
            {err("title")}
          </div>
          <div>
            <label htmlFor="kb-group" className="mb-1 block text-sm font-medium">
              {t("knowledge.field.group")}
            </label>
            <OptionPicker
              id="kb-group"
              options={groups.map((g) => ({ value: g, label: g }))}
              value={group}
              onChange={(v) => (setGroup(v), clear("group_name"))}
              onAdd={(name) => quickAddOption("knowledge_group", name)}
              className={`${input} ${errors.group_name ? inputError : ""}`}
            />
            {err("group_name")}
          </div>
        </div>

        <div>
          <label htmlFor="kb-symptom" className="mb-1 block text-sm font-medium">
            {t("knowledge.field.symptom")}
          </label>
          <textarea id="kb-symptom" rows={4} maxLength={5000} value={symptom} onChange={(e) => (setSymptom(e.target.value), clear("symptom"))} placeholder={t("knowledge.field.symptomHint")} className={`${input} ${errors.symptom ? inputError : ""}`} />
          {err("symptom")}
        </div>

        <PolicySectionsEditor
          sections={sections}
          onChange={setSections}
          errors={errors}
          onClearError={clear}
          labels={{
            legend: t("knowledge.stepsEditor.legend"),
            item: (n) => t("knowledge.stepsEditor.item", { n }),
            body: t("knowledge.stepsEditor.body"),
            add: t("knowledge.stepsEditor.add"),
            empty: t("knowledge.stepsEditor.empty"),
          }}
        />

        <div>
          <p className="mb-1 text-sm font-medium">{t("knowledge.field.files")}</p>
          {existing.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {existing.map((f) => (
                <li key={f.id} className="flex items-center gap-2 rounded-xl bg-subtle px-3 py-2 text-sm">
                  <DocumentLink href={`/files${f.url}`} name={f.name} className="min-w-0 flex-1 cursor-pointer truncate hover:underline">
                    {f.name}
                  </DocumentLink>
                  <button type="button" onClick={() => setRemoved((x) => [...x, f.id])} aria-label={`${t("common.delete")}: ${f.name}`} className="cursor-pointer text-faint hover:text-danger-500">
                    <XIcon width={14} height={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <DocumentPicker
            files={files}
            onChange={setFiles}
            max={Math.max(0, FILES_MAX - existing.length)}
            maxBytes={FILE_MAX_BYTES}
            accept={FILE_ACCEPT}
            hint={t("knowledge.field.filesHint")}
            onError={(message) => setResult({ ok: false, message })}
          />
          {err("files")}
        </div>

        <div className="flex justify-end gap-2">
          <Link href={article ? `/knowledge/${article.id}` : "/knowledge"} className={btn.secondary}>
            {t("common.cancel")}
          </Link>
          <button type="button" onClick={save} aria-busy={pending} className={btn.primary}>
            {pending ? <SpinnerIcon /> : <SaveIcon />}
            {t("common.save")}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
