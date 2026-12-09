-- CreateEnum
CREATE TYPE "LibraryCopyStatus" AS ENUM ('AVAILABLE', 'LOANED', 'LOST', 'REPAIR');

-- CreateTable
CREATE TABLE "LibraryBook" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "author" VARCHAR(120) NOT NULL,
    "publisher" VARCHAR(120),
    "isbn" VARCHAR(20),
    "category" VARCHAR(80),
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "LibraryBook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryCopy" (
    "id" UUID NOT NULL,
    "bookId" UUID NOT NULL,
    "accessionNumber" VARCHAR(40) NOT NULL,
    "status" "LibraryCopyStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "LibraryCopy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryLoan" (
    "id" UUID NOT NULL,
    "copyId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "dueDate" DATE NOT NULL,
    "checkedOutAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returnedAt" TIMESTAMPTZ(6),
    "issuedBy" UUID NOT NULL,
    "returnedBy" UUID,

    CONSTRAINT "LibraryLoan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LibraryBook_isbn_key" ON "LibraryBook"("isbn");

-- CreateIndex
CREATE INDEX "LibraryBook_title_author_idx" ON "LibraryBook"("title", "author");

-- CreateIndex
CREATE INDEX "LibraryBook_category_title_idx" ON "LibraryBook"("category", "title");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryCopy_accessionNumber_key" ON "LibraryCopy"("accessionNumber");

-- CreateIndex
CREATE INDEX "LibraryCopy_bookId_status_idx" ON "LibraryCopy"("bookId", "status");

-- CreateIndex
CREATE INDEX "LibraryLoan_studentId_returnedAt_dueDate_idx" ON "LibraryLoan"("studentId", "returnedAt", "dueDate");

-- CreateIndex
CREATE INDEX "LibraryLoan_copyId_returnedAt_idx" ON "LibraryLoan"("copyId", "returnedAt");

-- CreateIndex
CREATE INDEX "LibraryLoan_returnedAt_dueDate_idx" ON "LibraryLoan"("returnedAt", "dueDate");

-- AddForeignKey
ALTER TABLE "LibraryCopy" ADD CONSTRAINT "LibraryCopy_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "LibraryBook"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryLoan" ADD CONSTRAINT "LibraryLoan_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "LibraryCopy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryLoan" ADD CONSTRAINT "LibraryLoan_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
