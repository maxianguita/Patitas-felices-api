const {escapeHtml}=require('./security');
const nodemailer = require("nodemailer");

// ====================================================
// CONFIGURACIÓN
// ====================================================

const crearTransporter = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_APP_PASSWORD;

  if (!user || !pass) {
    throw new Error(
      "Las variables EMAIL_USER y EMAIL_APP_PASSWORD no están configuradas."
    );
  }

  return nodemailer.createTransport({
    service: "gmail",
    connectionTimeout:10000, socketTimeout:15000,

    auth: {
      user,
      pass,
    },
  });
};

// ====================================================
// LAYOUT BASE
// ====================================================

const crearHtmlBase = ({
  titulo,
  nombre,
  contenido,
  organizacionNombre,
}) => {
  return `
    <!DOCTYPE html>
    <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>

      <body
        style="
          margin:0;
          padding:0;
          background:#f5f5f5;
          font-family:Arial,Helvetica,sans-serif;
          color:#1f2937;
        "
      >
        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          style="padding:32px 16px;"
        >
          <tr>
            <td align="center">

              <table
                role="presentation"
                width="100%"
                cellspacing="0"
                cellpadding="0"
                border="0"
                style="
                  max-width:600px;
                  background:#ffffff;
                  border-radius:18px;
                  overflow:hidden;
                  box-shadow:0 4px 16px rgba(0,0,0,0.08);
                "
              >

                <tr>
                  <td
                    style="
                      background:#2E7D32;
                      padding:28px;
                      text-align:center;
                    "
                  >
                    <div
                      style="
                        font-size:28px;
                        font-weight:800;
                        color:#ffffff;
                      "
                    >
                      🐾 Patitas Felices
                    </div>
                  </td>
                </tr>

                <tr>
                  <td style="padding:32px;">

                    <h1
                      style="
                        margin:0 0 20px;
                        font-size:24px;
                        line-height:1.3;
                        color:#111827;
                      "
                    >
                      ${titulo}
                    </h1>

                    <p
                      style="
                        margin:0 0 18px;
                        font-size:16px;
                        line-height:1.7;
                      "
                    >
                      Hola <strong>${escapeHtml(nombre)}</strong>,
                    </p>

                    ${contenido}

                    ${
                      organizacionNombre
                        ? `
                          <div
                            style="
                              margin-top:28px;
                              padding:16px;
                              border-radius:12px;
                              background:#f0fdf4;
                              border:1px solid #dcfce7;
                            "
                          >
                            <div
                              style="
                                font-size:14px;
                                color:#166534;
                              "
                            >
                              Organización responsable
                            </div>

                            <div
                              style="
                                margin-top:4px;
                                font-size:16px;
                                font-weight:700;
                                color:#14532d;
                              "
                            >
                              ${escapeHtml(organizacionNombre)}
                            </div>
                          </div>
                        `
                        : ""
                    }

                    <p
                      style="
                        margin:30px 0 0;
                        font-size:14px;
                        line-height:1.6;
                        color:#6b7280;
                      "
                    >
                      Gracias por elegir la adopción responsable.
                    </p>

                  </td>
                </tr>

                <tr>
                  <td
                    style="
                      padding:20px 32px;
                      background:#f9fafb;
                      text-align:center;
                      font-size:12px;
                      color:#9ca3af;
                    "
                  >
                    Patitas Felices · Conectando animales con nuevas familias
                  </td>
                </tr>

              </table>

            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
};

// ====================================================
// SOLICITUD RECIBIDA
// ====================================================

const enviarSolicitudRecibida = async ({
  seguimientoUrl,
  destinatario,
  nombre,
  animalNombre,
  organizacionNombre,
  organizacionEmail,
}) => {
  const transporter =
    crearTransporter();

  const contenido = `
    <p
      style="
        margin:0 0 18px;
        font-size:16px;
        line-height:1.7;
      "
    >
      Recibimos correctamente tu solicitud para adoptar a
      <strong>${escapeHtml(animalNombre)}</strong>.
    </p>

    <p
      style="
        margin:0;
        font-size:16px;
        line-height:1.7;
      "
    >
      La organización responsable revisará la información
      que enviaste. Te avisaremos por correo cuando haya
      novedades sobre tu solicitud.
    </p>
  `;

  await transporter.sendMail({
    from: `"Patitas Felices" <${process.env.EMAIL_USER}>`,

    to: destinatario,

    replyTo:
      organizacionEmail ||
      process.env.EMAIL_USER,

    subject:
      `🐾 Recibimos tu solicitud para adoptar a ${animalNombre}`,

    text:
      `Hola ${nombre}. ${seguimientoUrl ? "Seguimiento privado: " + seguimientoUrl + ". " : ""}Recibimos correctamente tu solicitud para adoptar a ${animalNombre}. ${organizacionNombre} revisará tu solicitud y te avisaremos cuando haya novedades.`,

    html: crearHtmlBase({
      titulo: "Recibimos tu solicitud 🐾",
      nombre,
      contenido:contenido+(seguimientoUrl?'<p><a href="'+escapeHtml(seguimientoUrl)+'">Seguir mi solicitud</a></p><p>Este enlace es privado. Guardalo y no lo compartas.</p>':''),
      organizacionNombre,
    }),
  });
};

// ====================================================
// SOLICITUD APROBADA
// ====================================================

const enviarSolicitudAprobada = async ({
  destinatario,
  nombre,
  animalNombre,
  organizacionNombre,
  organizacionEmail,
}) => {
  const transporter =
    crearTransporter();

  const contenido = `
    <p
      style="
        margin:0 0 18px;
        font-size:16px;
        line-height:1.7;
      "
    >
      Tenemos buenas noticias.
    </p>

    <p
      style="
        margin:0 0 18px;
        font-size:16px;
        line-height:1.7;
      "
    >
      Tu solicitud para adoptar a
      <strong>${escapeHtml(animalNombre)}</strong>
      fue <strong style="color:#2E7D32;">aprobada</strong>.
    </p>

    <p
      style="
        margin:0;
        font-size:16px;
        line-height:1.7;
      "
    >
      La organización responsable podrá ponerse en contacto
      con vos para continuar con los próximos pasos del
      proceso de adopción.
    </p>
  `;

  await transporter.sendMail({
    from: `"Patitas Felices" <${process.env.EMAIL_USER}>`,

    to: destinatario,

    replyTo:
      organizacionEmail ||
      process.env.EMAIL_USER,

    subject:
      `💚 Tu solicitud para adoptar a ${animalNombre} fue aprobada`,

    text:
      `Hola ${nombre}. Tu solicitud para adoptar a ${animalNombre} fue aprobada por ${organizacionNombre}. La organización podrá ponerse en contacto con vos para continuar el proceso.`,

    html: crearHtmlBase({
      titulo: "¡Tu solicitud fue aprobada! 💚",
      nombre,
      contenido,
      organizacionNombre,
    }),
  });
};

// ====================================================
// SOLICITUD RECHAZADA
// ====================================================

const enviarSolicitudRechazada = async ({
  destinatario,
  nombre,
  animalNombre,
  organizacionNombre,
  organizacionEmail,
}) => {
  const transporter =
    crearTransporter();

  const contenido = `
    <p
      style="
        margin:0 0 18px;
        font-size:16px;
        line-height:1.7;
      "
    >
      Queremos informarte que tu solicitud para adoptar a
      <strong>${escapeHtml(animalNombre)}</strong>
      no fue aprobada en esta oportunidad.
    </p>

    <p
      style="
        margin:0;
        font-size:16px;
        line-height:1.7;
      "
    >
      Esto no impide que puedas conocer otros animales
      publicados en Patitas Felices y enviar una nueva
      solicitud de adopción.
    </p>
  `;

  await transporter.sendMail({
    from: `"Patitas Felices" <${process.env.EMAIL_USER}>`,

    to: destinatario,

    replyTo:
      organizacionEmail ||
      process.env.EMAIL_USER,

    subject:
      `Actualización sobre tu solicitud para adoptar a ${animalNombre}`,

    text:
      `Hola ${nombre}. Tu solicitud para adoptar a ${animalNombre} no fue aprobada en esta oportunidad. Podés seguir conociendo otros animales disponibles en Patitas Felices.`,

    html: crearHtmlBase({
      titulo:
        "Actualización sobre tu solicitud",
      nombre,
      contenido,
      organizacionNombre,
    }),
  });
};

// ====================================================
// EXPORTACIONES
// ====================================================

module.exports = {
  enviarSolicitudRecibida,
  enviarSolicitudAprobada,
  enviarSolicitudRechazada,
};