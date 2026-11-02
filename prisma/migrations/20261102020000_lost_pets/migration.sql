ALTER TABLE "AvisoHallazgo"
 ADD COLUMN "categoria" TEXT NOT NULL DEFAULT 'encontrado',
 ADD COLUMN "nombreAnimal" TEXT,
 ADD COLUMN "color" TEXT,
 ADD COLUMN "tamanio" TEXT,
 ADD COLUMN "sexo" TEXT;
