
"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/app/StateViews";
import { useI18n } from "@/hooks/useI18n";
import { ApiError } from "@/lib/api";
import {
  canCreateContent,
  canEditContent,
  isAdminRole,
} from "@/lib/permissions";
import { platformService } from "@/services/platform.service";
import type { Content, ContentFormat } from "@/types/content";
import type { Level, Specialty, Subject } from "@/types/platform";
import type { User } from "@/types/user";

const inputClass =
  "rounded-2xl border border-slate-200 px-4 py-3 font-bold outline-none focus:border-[#0f5f3a]";

type ContentTranslation = {
  id: string;
  content_id: string;
  language: string;
  title: string;
  description?: string | null;
};

function normalizeLanguage(language?: string | null): string {
  return (language || "")
    .trim()
    .replace("_", "-")
    .split("-")[0]
    .toUpperCase();
}

function getFrenchTranslation(
  translations: ContentTranslation[] | null | undefined,
): ContentTranslation | undefined {
  return translations?.find(
    (translation) => normalizeLanguage(translation.language) === "FR",
  );
}

export function ContentEditor({
  user,
  content,
  subjects,
  levels,
  specialties,
  defaultType = "COURS",
  scope,
  lockedType,
  redirectBasePath,
  reload,
}: {
  user: User;
  content: Content | null;
  subjects: Subject[];
  levels: Level[];
  specialties: Specialty[];
  defaultType?: string;
  scope:
    | "admin"
    | "teacher"
    | "courses"
    | "exercises"
    | "subjects"
    | "books";
  lockedType?: string;
  redirectBasePath?: string;
  reload: () => Promise<void>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useI18n(user);

  const canSubmit = content
    ? canEditContent(user, content)
    : canCreateContent(user);

  const initialFrenchTranslation = getFrenchTranslation(
    content?.translations as ContentTranslation[] | undefined,
  );

  const [form, setForm] = useState({
    title:
      initialFrenchTranslation?.title ||
      content?.title ||
      "",
    description:
      initialFrenchTranslation?.description ||
      content?.description ||
      "",
    subject_id:
      content?.subject_id ||
      searchParams.get("subject_id") ||
      "",
    level_ids:
      content?.level_ids ||
      content?.levels?.map((level) => level.id) ||
      (searchParams.get("level_id")
        ? [searchParams.get("level_id")!]
        : []),
    specialty_ids:
      content?.specialty_ids ||
      content?.specialties?.map((specialty) => specialty.id) ||
      [],
    content_type:
      lockedType ||
      content?.content_type ||
      defaultType,
    content_format:
      content?.content_format || "PDF",
    content_details:
      content?.content_details || "",
    file_url: content?.file_url || "",
    thumbnail_url: content?.thumbnail_url || "",
    status: content?.status || "PENDING",
    is_premium: Boolean(content?.is_premium),
    is_available_offline: Boolean(content?.is_available_offline),
    price_xaf: content?.price_xaf ?? 0,
    chariow_product_id: content?.chariow_product_id ?? "",
    difficulty_level: content?.difficulty_level || "",
    estimated_duration_minutes:
      content?.estimated_duration_minutes
        ? String(content.estimated_duration_minutes)
        : "",
    tags: content?.tags || "",
  });

  const [file, setFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<File | null>(null);

  const [relatedContentIds, setRelatedContentIds] = useState<string[]>(
    content?.related_contents?.map((item) => item.id) || [],
  );

  const [availableContents, setAvailableContents] = useState<Content[]>([]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadRelatedContents() {
      try {
        if (!form.subject_id || form.level_ids.length === 0) {
          if (!cancelled) {
            setAvailableContents([]);
          }
          return;
        }

        const currentType = lockedType || form.content_type;

        const contents = await platformService.contents.relatedOptions({
          level_id: form.level_ids[0],
          subject_id: form.subject_id,
          target_type: currentType,
          exclude_id: content?.id,
        });

        if (!cancelled) {
          setAvailableContents(contents);
        }
      } catch (err) {
        console.error("Erreur chargement contenus liés", err);

        if (!cancelled) {
          setAvailableContents([]);
        }
      }
    }

    void loadRelatedContents();

    return () => {
      cancelled = true;
    };
  }, [
    form.subject_id,
    form.level_ids,
    form.content_type,
    lockedType,
    content?.id,
  ]);

  useEffect(() => {
    if (!content?.id) {
      return;
    }

    let cancelled = false;

    async function loadFrenchTranslation() {
      try {
        const translations =
          (await platformService.contents.translations(
            content!.id,
          )) as ContentTranslation[];

        if (cancelled) {
          return;
        }

        const frenchTranslation = getFrenchTranslation(translations);

        if (!frenchTranslation) {
          return;
        }

        setForm((current) => ({
          ...current,
          title: frenchTranslation.title || "",
          description: frenchTranslation.description || "",
        }));
      } catch (err) {
        console.error(
          "Erreur de chargement de la traduction française du contenu",
          err,
        );
      }
    }

    void loadFrenchTranslation();

    return () => {
      cancelled = true;
    };
  }, [content?.id]);

  
  async function saveFrenchTranslation(
    contentId: string,
    title: string,
    description: string,
  ): Promise<ContentTranslation> {
    const cleanTitle = title.trim();
  
    if (!cleanTitle) {
      throw new Error("Le titre du contenu est obligatoire.");
    }
  
    const translations =
      (await platformService.contents.translations(
        contentId,
      )) as ContentTranslation[];
  
    const frenchTranslation = getFrenchTranslation(translations);
  
    const translationPayload = {
      content_id: contentId,
      language: "FR",
      title: cleanTitle,
      description: description.trim() || null,
    };
  
    const savedTranslation = frenchTranslation
      ? await platformService.contents.updateTranslation(
          frenchTranslation.id,
          translationPayload,
        )
      : await platformService.contents.createTranslation(
          translationPayload,
        );
  
    const result = savedTranslation as ContentTranslation;
  
    if (
      !result ||
      typeof result !== "object" ||
      !result.id ||
      !result.title?.trim()
    ) {
      throw new Error(
        "L'API n'a pas confirmé l'enregistrement de la traduction française. Vérifiez la réponse de la requête dans l'onglet Réseau du navigateur.",
      );
    }
  
    if (result.title.trim() !== cleanTitle) {
      throw new Error(
        "L'API a retourné un titre différent de celui saisi. Vérifiez la réponse de la requête dans l'onglet Réseau du navigateur.",
      );
    }
  
    return result;
  }


  async function submit() {
    if (!canSubmit || saving) {
      return;
    }

    setStatus(null);
    setError(null);

    if (
      !form.subject_id ||
      form.level_ids.length === 0 ||
      !form.content_type ||
      !form.content_format
    ) {
      setError(t("content.validation"));
      return;
    }

    if (
      form.content_format === "TEXT" &&
      !form.content_details.trim()
    ) {
      setError(
        "Veuillez saisir le contenu textuel avant de continuer.",
      );
      return;
    }

    if (!form.title.trim()) {
      setError("Le titre du contenu est obligatoire.");
      return;
    }

    if (form.content_type === "LIVRE") {
      const price = Number(form.price_xaf);
    
      if (!Number.isInteger(price) || price < 0) {
        setError("Le prix du livre doit être un nombre entier positif ou nul.");
        return;
      }
    
      if (price > 0 && !form.chariow_product_id.trim()) {
        setError("Le Chariow Product ID est obligatoire pour un livre payant.");
        return;
      }
    }

    setSaving(true);

    try {
      let fileUrl = form.file_url || null;
      let thumbnailUrl = form.thumbnail_url || null;

      if (
        file &&
        form.content_format !== "TEXT" &&
        form.content_format !== "EXTERNAL"
      ) {
        const upload =
          form.content_format === "VIDEO"
            ? await platformService.uploads.contentVideo(file)
            : form.content_format === "AUDIO"
              ? await platformService.uploads.contentAudio(file)
              : await platformService.uploads.contentFile(file);

        fileUrl = upload.file_url;
      }

      if (thumbnail) {
        const uploadedThumbnail =
          await platformService.uploads.contentThumbnail(thumbnail);

        thumbnailUrl = uploadedThumbnail.file_url;
      }

      // Le titre et la description ne sont pas des champs persistés
      // par le schéma ContentCreate du backend.
      // Ils sont enregistrés séparément dans content_translations.
      const payload = {
        author_id: content?.author_id || user.id,
        subject_id: form.subject_id,
        level_ids: form.level_ids,
        specialty_ids: form.specialty_ids,
        related_content_ids: relatedContentIds,
        content_type: lockedType || form.content_type,
        content_format: form.content_format,
        content_details: form.content_details.trim() || null,
        file_url: fileUrl,
        thumbnail_url: thumbnailUrl,
        status: isAdminRole(user) ? form.status : "PENDING",
        is_premium: form.is_premium,
        is_available_offline: form.is_available_offline,
        price_xaf:
          form.content_type === "LIVRE"
            ? Number(form.price_xaf)
            : 0,
        
        chariow_product_id:
          form.content_type === "LIVRE" && Number(form.price_xaf) > 0
            ? form.chariow_product_id.trim()
            : null,
        version: content?.version || 1,
        difficulty_level: form.difficulty_level || null,
        estimated_duration_minutes:
          form.estimated_duration_minutes
            ? Number(form.estimated_duration_minutes)
            : null,
        tags: form.tags || null,
      };

      const saved = content
        ? await platformService.contents.update(content.id, payload)
        : await platformService.contents.create(payload);

      if (!saved?.id) {
        throw new Error(
          "L'API n'a pas retourné l'identifiant du contenu enregistré.",
        );
      }

      // Enregistrer le titre et la description dans la traduction FR.
      await saveFrenchTranslation(
        saved.id,
        form.title,
        form.description,
      );

      await reload();

      setStatus(t("common.success"));

      const basePath =
        redirectBasePath ||
        (scope === "admin"
          ? "/admin/contents"
          : scope === "teacher"
            ? "/teacher/contents"
            : scope === "exercises"
              ? "/exercises"
              : scope === "subjects"
                ? "/subjects"
                : "/courses");

      router.push(`${basePath}/${saved.id}`);
    } catch (err) {
      console.error("Erreur lors de l'enregistrement du contenu", err);

      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("admin.errorSave"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!canSubmit) {
    return (
      <EmptyState
        title={t("subject.notAllowed")}
        message={t("subject.notAllowedHelp")}
      />
    );
  }

  return (
    <section className="rounded-[2rem] bg-white p-7 shadow-xl shadow-[#082f1f]/5">
      <p className="text-sm font-black uppercase tracking-[0.22em] text-[#b88a00]">
        {t("content.content")}
      </p>

      <h3 className="mt-2 text-3xl font-black text-[#071d3a]">
        {content ? t("content.edit") : t("content.add")}
      </h3>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Field label={t("content.title")}>
          <input
            value={form.title}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                title: event.target.value,
              }))
            }
            className={inputClass}
            required
          />
        </Field>

        <Field label={t("content.type")}>
          {lockedType ? (
            <input
              value={lockedType}
              readOnly
              className={`${inputClass} bg-slate-50`}
            />
          ) : (
            <select
              value={form.content_type}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  content_type: event.target.value,
                }))
              }
              className={inputClass}
            >
              {["COURS", "EXERCICE", "SUJET", "LIVRE"].map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="Format du contenu">
          <select
            value={form.content_format}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                content_format: event.target.value as ContentFormat,
              }))
            }
            className={inputClass}
          >
            <option value="TEXT">Texte</option>
            <option value="PDF">PDF</option>
            <option value="VIDEO">Vidéo</option>
            <option value="AUDIO">Audio</option>
            <option value="IMAGE">Image</option>
            <option value="EXTERNAL">Lien externe</option>
          </select>
        </Field>

        {form.content_type === "LIVRE" && (
  <>
    <Field label="Prix du livre (FCFA)">
      <input
        type="number"
        min="0"
        step="1"
        value={form.price_xaf}
        onChange={(event) =>
          setForm((current) => ({
            ...current,
            price_xaf: Number(event.target.value),
          }))
        }
        className={inputClass}
        placeholder="0 pour un livre gratuit"
      />
    </Field>

    {Number(form.price_xaf) > 0 && (
              <Field label="Chariow Product ID (obligatoire)">
                <input
                  type="text"
                  value={form.chariow_product_id}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      chariow_product_id: event.target.value.trim(),
                    }))
                  }
                  className={inputClass}
                  placeholder="Exemple : prd_oak61rxd"
                  required
                />
                <p className="mt-1 text-xs text-slate-500">
                  Saisis l'identifiant du produit créé dans ta boutique Chariow.
                </p>
              </Field>
            )}
          </>
        )}

        <Field label={t("common.level")}>
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4">
            {levels.map((level) => {
              const checked = form.level_ids.includes(level.id);

              return (
                <label
                  key={level.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        level_ids: event.target.checked
                          ? [...current.level_ids, level.id]
                          : current.level_ids.filter(
                              (id) => id !== level.id,
                            ),
                      }));
                    }}
                    className="h-4 w-4 rounded border-slate-300"
                  />

                  <span className="text-sm font-bold text-slate-700">
                    {level.name_fr}
                  </span>
                </label>
              );
            })}
          </div>

          {form.level_ids.length > 0 && (
            <p className="text-xs font-bold text-slate-500">
              {form.level_ids.length} niveau(x) sélectionné(s)
            </p>
          )}
        </Field>

        <Field label={t("common.subject")}>
          <select
            value={form.subject_id}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                subject_id: event.target.value,
              }))
            }
            className={inputClass}
          >
            <option value="">{t("common.subject")}</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name_fr}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("subject.specialty")}>
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4">
            {specialties.length === 0 ? (
              <p className="text-sm text-slate-500">
                {t("subject.noSpecialty")}
              </p>
            ) : (
              specialties.map((specialty) => {
                const checked = form.specialty_ids.includes(specialty.id);

                return (
                  <label
                    key={specialty.id}
                    className="flex cursor-pointer items-center gap-3 rounded-xl p-2 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          specialty_ids: event.target.checked
                            ? [
                                ...current.specialty_ids,
                                specialty.id,
                              ]
                            : current.specialty_ids.filter(
                                (id) => id !== specialty.id,
                              ),
                        }));
                      }}
                      className="h-4 w-4 rounded border-slate-300"
                    />

                    <span className="text-sm font-bold text-slate-700">
                      {specialty.name_fr}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          {form.specialty_ids.length > 0 && (
            <p className="text-xs font-bold text-slate-500">
              {form.specialty_ids.length} spécialité(s) sélectionnée(s)
            </p>
          )}
        </Field>

        <Field label={t("content.difficulty")}>
          <input
            value={form.difficulty_level}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                difficulty_level: event.target.value,
              }))
            }
            className={inputClass}
          />
        </Field>

        <Field label={t("content.duration")}>
          <input
            type="number"
            min="0"
            value={form.estimated_duration_minutes}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                estimated_duration_minutes: event.target.value,
              }))
            }
            className={inputClass}
          />
        </Field>

        <Field label={t("content.tags")}>
          <input
            value={form.tags}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                tags: event.target.value,
              }))
            }
            className={inputClass}
          />
        </Field>

        {isAdminRole(user) && (
          <Field label={t("common.status")}>
            <select
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  status: event.target.value,
                }))
              }
              className={inputClass}
            >
              <option value="PENDING">
                {t("content.pendingReview")}
              </option>
              <option value="APPROVED">
                {t("content.published")}
              </option>
              <option value="ARCHIVED">
                {t("content.archived")}
              </option>
            </select>
          </Field>
        )}
      </div>

      <Field label="Détails du contenu (facultatif)">
        <textarea
          value={form.content_details}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              content_details: event.target.value,
            }))
          }
          placeholder="Saisissez les explications, le cours ou les informations complémentaires..."
          className={`${inputClass} min-h-40`}
        />
        <p className="text-xs font-medium text-slate-500">
          Ce champ est facultatif. Vous pouvez le laisser vide,
          notamment pour les contenus PDF, vidéo ou audio.
        </p>
      </Field>

      <Field label={t("content.description")}>
        <textarea
          value={form.description}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
          className={`${inputClass} min-h-32`}
        />
      </Field>

      {form.subject_id && form.level_ids.length > 0 && (
        <Field label="Contenus liés (optionnel)">
          <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4">
            {availableContents.length === 0 ? (
              <p className="text-sm text-slate-500">
                Aucun contenu disponible pour ce niveau et cette matière.
              </p>
            ) : (
              availableContents.map((item) => {
                const checked = relatedContentIds.includes(item.id);
                const frenchTranslation = getFrenchTranslation(
                  item.translations as ContentTranslation[] | undefined,
                );

                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg p-2 transition hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      value={item.id}
                      checked={checked}
                      onChange={(event) => {
                        if (event.target.checked) {
                          setRelatedContentIds((previous) => [
                            ...previous,
                            item.id,
                          ]);
                        } else {
                          setRelatedContentIds((previous) =>
                            previous.filter((id) => id !== item.id),
                          );
                        }
                      }}
                      className="h-4 w-4 rounded border-slate-300"
                    />

                    <div className="flex flex-col">
                      <span className="text-sm font-medium text-slate-700">
                        {frenchTranslation?.title ||
                          item.title ||
                          "Sans titre"}
                      </span>
                      <span className="text-xs text-slate-400">
                        {item.content_type}
                      </span>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          {relatedContentIds.length > 0 && (
            <p className="mt-2 text-xs text-slate-500">
              {relatedContentIds.length} contenu(s) sélectionné(s)
            </p>
          )}
        </Field>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <UploadField
          label={t("content.mainFile")}
          file={file}
          onChange={setFile}
          accept={
            form.content_format === "VIDEO"
              ? "video/*"
              : form.content_format === "AUDIO"
                ? "audio/*"
                : form.content_format === "IMAGE"
                  ? "image/*"
                  : form.content_format === "PDF"
                    ? "application/pdf"
                    : undefined
          }
        />

        <UploadField
          label={t("content.thumbnail")}
          file={thumbnail}
          onChange={setThumbnail}
          accept="image/*"
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-4">
        <Check
          label="Premium"
          checked={form.is_premium}
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              is_premium: value,
            }))
          }
        />

        <Check
          label={t("content.offline")}
          checked={form.is_available_offline}
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              is_available_offline: value,
            }))
          }
        />
      </div>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={saving}
        className="mt-6 rounded-full bg-[#0f5f3a] px-6 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? t("common.loading") : t("action.save")}
      </button>

      {status && (
        <p className="mt-4 text-sm font-black text-[#0f5f3a]">
          {status}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700"
        >
          {error}
        </p>
      )}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="mt-4 grid gap-2 text-sm font-black text-[#071d3a]">
      {label}
      {children}
    </label>
  );
}

function UploadField({
  label,
  file,
  accept,
  onChange,
}: {
  label: string;
  file: File | null;
  accept?: string;
  onChange: (file: File | null) => void;
}) {
  return (
    <label className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm font-bold text-slate-500">
      {file?.name || label}
      <input
        className="hidden"
        type="file"
        accept={accept}
        onChange={(event) =>
          onChange(event.target.files?.[0] || null)
        }
      />
    </label>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-600">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
