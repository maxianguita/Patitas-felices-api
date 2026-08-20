-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "resetTokenExpira" TIMESTAMP(3),
ADD COLUMN     "resetTokenHash" TEXT;
