-- DropForeignKey
ALTER TABLE "public"."Necesidad" DROP CONSTRAINT "Necesidad_animalId_fkey";

-- AlterTable
ALTER TABLE "Animal" ADD COLUMN     "castrado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "desparasitado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "edad" TEXT,
ADD COLUMN     "estadoSalud" TEXT,
ADD COLUMN     "fechaActualizacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "localidad" TEXT,
ADD COLUMN     "organizacionId" INTEGER,
ADD COLUMN     "personalidad" TEXT,
ADD COLUMN     "publicado" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "raza" TEXT,
ADD COLUMN     "requisitos" TEXT,
ADD COLUMN     "sexo" TEXT,
ADD COLUMN     "tamanio" TEXT,
ADD COLUMN     "vacunado" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "estado" SET DEFAULT 'disponible';

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "fechaActualizacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "nombre" TEXT,
ADD COLUMN     "organizacionId" INTEGER,
ALTER COLUMN "rol" SET DEFAULT 'admin';

-- CreateTable
CREATE TABLE "Organizacion" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT,
    "localidad" TEXT,
    "provincia" TEXT,
    "direccion" TEXT,
    "descripcion" TEXT,
    "logo" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaActualizacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organizacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudAdopcion" (
    "id" SERIAL NOT NULL,
    "nombreCompleto" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "localidad" TEXT NOT NULL,
    "vivienda" TEXT NOT NULL,
    "otrosAnimales" TEXT,
    "motivo" TEXT NOT NULL,
    "aceptaContacto" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'nueva',
    "observaciones" TEXT,
    "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaActualizacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "animalId" INTEGER NOT NULL,
    "organizacionId" INTEGER,

    CONSTRAINT "SolicitudAdopcion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organizacion_email_key" ON "Organizacion"("email");

-- CreateIndex
CREATE INDEX "SolicitudAdopcion_animalId_idx" ON "SolicitudAdopcion"("animalId");

-- CreateIndex
CREATE INDEX "SolicitudAdopcion_organizacionId_idx" ON "SolicitudAdopcion"("organizacionId");

-- CreateIndex
CREATE INDEX "SolicitudAdopcion_estado_idx" ON "SolicitudAdopcion"("estado");

-- CreateIndex
CREATE INDEX "Animal_organizacionId_idx" ON "Animal"("organizacionId");

-- CreateIndex
CREATE INDEX "Animal_estado_idx" ON "Animal"("estado");

-- CreateIndex
CREATE INDEX "Animal_publicado_idx" ON "Animal"("publicado");

-- CreateIndex
CREATE INDEX "Necesidad_animalId_idx" ON "Necesidad"("animalId");

-- CreateIndex
CREATE INDEX "Usuario_organizacionId_idx" ON "Usuario"("organizacionId");

-- AddForeignKey
ALTER TABLE "Animal" ADD CONSTRAINT "Animal_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Necesidad" ADD CONSTRAINT "Necesidad_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAdopcion" ADD CONSTRAINT "SolicitudAdopcion_animalId_fkey" FOREIGN KEY ("animalId") REFERENCES "Animal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudAdopcion" ADD CONSTRAINT "SolicitudAdopcion_organizacionId_fkey" FOREIGN KEY ("organizacionId") REFERENCES "Organizacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
