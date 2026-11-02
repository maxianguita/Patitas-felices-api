CREATE TABLE "AvisoHallazgo" (
 "id" SERIAL NOT NULL,
 "tipo" TEXT NOT NULL,
 "situacion" TEXT NOT NULL,
 "descripcion" TEXT NOT NULL,
 "localidad" TEXT NOT NULL,
 "zona" TEXT NOT NULL,
 "imagen" TEXT NOT NULL,
 "fechaAvistamiento" TIMESTAMP(3) NOT NULL,
 "nombreContacto" TEXT NOT NULL,
 "emailContacto" TEXT NOT NULL,
 "telefonoContacto" TEXT,
 "aceptaContacto" BOOLEAN NOT NULL,
 "estadoRevision" TEXT NOT NULL DEFAULT 'pendiente',
 "estadoCaso" TEXT NOT NULL DEFAULT 'abierto',
 "motivoModeracion" TEXT,
 "moderadorId" INTEGER,
 "moderadoEn" TIMESTAMP(3),
 "gestionTokenHash" TEXT NOT NULL,
 "gestionExpira" TIMESTAMP(3) NOT NULL,
 "expiraPublicacion" TIMESTAMP(3) NOT NULL,
 "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "fechaActualizacion" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "AvisoHallazgo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AvisoHallazgo_gestionTokenHash_key" ON "AvisoHallazgo"("gestionTokenHash");
CREATE INDEX "AvisoHallazgo_estadoRevision_expiraPublicacion_idx" ON "AvisoHallazgo"("estadoRevision", "expiraPublicacion");
CREATE INDEX "AvisoHallazgo_localidad_idx" ON "AvisoHallazgo"("localidad");
ALTER TABLE "AvisoHallazgo" ADD CONSTRAINT "AvisoHallazgo_moderadorId_fkey" FOREIGN KEY ("moderadorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "MensajeHallazgo" (
 "id" SERIAL NOT NULL,
 "avisoId" INTEGER NOT NULL,
 "nombre" TEXT NOT NULL,
 "email" TEXT NOT NULL,
 "mensaje" TEXT NOT NULL,
 "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "MensajeHallazgo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MensajeHallazgo_avisoId_fechaCreacion_idx" ON "MensajeHallazgo"("avisoId", "fechaCreacion");
ALTER TABLE "MensajeHallazgo" ADD CONSTRAINT "MensajeHallazgo_avisoId_fkey" FOREIGN KEY ("avisoId") REFERENCES "AvisoHallazgo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
