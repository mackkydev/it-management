-- คลังความรู้ (Knowledge) — คู่กับ migration MySQL ชื่อเดียวกัน
CREATE TABLE "knowledge_articles" (
    "id" BIGSERIAL NOT NULL,
    "title" CITEXT NOT NULL,
    "group_name" CITEXT,
    "symptom" CITEXT,
    "sections" JSONB NOT NULL,
    "created_by" BIGINT,
    "updated_by" BIGINT,
    "created_at" TIMESTAMP(0),
    "updated_at" TIMESTAMP(0),
    "deleted_at" TIMESTAMP(0),

    CONSTRAINT "knowledge_articles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "knowledge_files" (
    "id" BIGSERIAL NOT NULL,
    "article_id" BIGINT NOT NULL,
    "original_name" CITEXT NOT NULL,
    "path" CITEXT NOT NULL,
    "mime" CITEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploaded_by" BIGINT,
    "created_at" TIMESTAMP(0),
    "updated_at" TIMESTAMP(0),

    CONSTRAINT "knowledge_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "knowledge_articles_group_name_index" ON "knowledge_articles"("group_name");
CREATE INDEX "knowledge_articles_deleted_at_index" ON "knowledge_articles"("deleted_at");
CREATE INDEX "knowledge_articles_created_by_index" ON "knowledge_articles"("created_by");
CREATE INDEX "knowledge_articles_updated_by_index" ON "knowledge_articles"("updated_by");
CREATE INDEX "knowledge_files_article_id_index" ON "knowledge_files"("article_id");
CREATE INDEX "knowledge_files_uploaded_by_index" ON "knowledge_files"("uploaded_by");

ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_created_by_foreign" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_updated_by_foreign" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "knowledge_files" ADD CONSTRAINT "knowledge_files_article_id_foreign" FOREIGN KEY ("article_id") REFERENCES "knowledge_articles"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "knowledge_files" ADD CONSTRAINT "knowledge_files_uploaded_by_foreign" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
