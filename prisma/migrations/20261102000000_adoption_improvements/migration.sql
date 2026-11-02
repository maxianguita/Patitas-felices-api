ALTER TABLE "Animal" ADD COLUMN "fotos" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "videoUrl" TEXT, ADD COLUMN "edadMeses" INTEGER, ADD COLUMN "compatibleNinios" TEXT NOT NULL DEFAULT 'sin_evaluar', ADD COLUMN "compatiblePerros" TEXT NOT NULL DEFAULT 'sin_evaluar', ADD COLUMN "compatibleGatos" TEXT NOT NULL DEFAULT 'sin_evaluar', ADD COLUMN "historiaPublica" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "historiaAdopcion" TEXT;
ALTER TABLE "Organizacion" ADD COLUMN "verificada" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "latitud" DOUBLE PRECISION, ADD COLUMN "longitud" DOUBLE PRECISION, ADD COLUMN "mostrarUbicacion" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SolicitudAdopcion" ADD COLUMN "seguimientoTokenHash" TEXT, ADD COLUMN "seguimientoExpira" TIMESTAMP(3);
CREATE UNIQUE INDEX "SolicitudAdopcion_seguimientoTokenHash_key" ON "SolicitudAdopcion"("seguimientoTokenHash");
ALTER TABLE "Usuario" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
