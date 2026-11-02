function animalFields(body) {
  const data = {};
  for (const key of ['sexo', 'edad', 'tamanio', 'raza', 'personalidad', 'estadoSalud', 'requisitos', 'localidad', 'historiaAdopcion']) if (body[key] !== undefined) data[key] = String(body[key] || '').trim().slice(0, 5000) || null;
  for (const key of ['vacunado', 'castrado', 'desparasitado', 'historiaPublica']) if (body[key] !== undefined) {
    if (![true, false, 'true', 'false'].includes(body[key])) throw Object.assign(new Error('Indicador inválido.'), {
      status: 400
    });
    data[key] = body[key] === true || body[key] === 'true';
  }
  for (const key of ['compatibleNinios', 'compatiblePerros', 'compatibleGatos']) if (body[key] !== undefined) {
    if (!['si', 'no', 'sin_evaluar'].includes(body[key])) throw Object.assign(new Error('Compatibilidad inválida.'), {
      status: 400
    });
    data[key] = body[key];
  }
  if (body.edadMeses !== undefined) {
    const v = body.edadMeses === '' ? null : Number(body.edadMeses);
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 600)) throw Object.assign(new Error('La edad debe estar entre 0 y 600 meses.'), {
      status: 400
    });
    data.edadMeses = v;
  }
  if (body.videoUrl !== undefined) {
    const url = String(body.videoUrl || '').trim();
    if (url) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        throw Object.assign(new Error('Enlace de video inválido.'), {
          status: 400
        });
      }
      if (parsed.protocol !== 'https:' || !['youtube.com', 'www.youtube.com', 'youtu.be', 'vimeo.com', 'www.vimeo.com'].includes(parsed.hostname)) throw Object.assign(new Error('Usá un enlace HTTPS de YouTube o Vimeo.'), {
        status: 400
      });
    }
    data.videoUrl = url || null;
  }
  return data;
}
module.exports = animalFields;
