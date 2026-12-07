// Asistente de documentación (R-#20) en el sitio: las dos entradas del
// documentador —URL de una noticia y notas propias— a través del proxy firmado
// `/api/asistente/**`.
//
// La billetera del spec debe estar en el `DOCUMENTER_WALLETS` del servidor:
//
//   SITE_URL=https://sivel.xyz:9001 \
//   TEST_PRIVATE_KEY="$(cat ~/.config/sivel3-e2e/documenter.key)" \
//     bin/m test:e2e asistente
//
// `E2E_ASISTENTE_MODELO=0` omite la extracción con el modelo. La ingesta es
// idempotente: el URL se descarga una vez y luego se reutiliza el texto guardado.
// El spec borra la ingesta al terminar (la fuente cacheada se conserva).
import { createHash, randomUUID } from 'node:crypto'
import { initTestEnv } from '@pasosdejesus/m/e2e'
import { siteBase, sleep, ok, fail, summary } from '../helpers/site.mjs'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const env = await initTestEnv()
const CUENTA = env.account
const BASE = siteBase()
const URL_NOTICIA =
  process.env.E2E_ASISTENTE_URL ||
  'https://es.wikipedia.org/wiki/Conflicto_armado_interno_en_Colombia'
const CON_MODELO = process.env.E2E_ASISTENTE_MODELO !== '0'
const ESPERA_INGESTA_MS = 120000

const sha256 = (texto) => createHash('sha256').update(texto).digest('hex')

async function cabecerasFirmadas(metodo, rutaConQuery, cuerpo) {
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = randomUUID()
  const mensaje = `asistente:${metodo}:${rutaConQuery}:${sha256(cuerpo)}:${timestamp}:${nonce}`
  const signature = await CUENTA.signMessage({ message: mensaje })
  return {
    'X-Documenter-Address': CUENTA.address,
    'X-Documenter-Signature': signature,
    'X-Documenter-Timestamp': String(timestamp),
    'X-Documenter-Nonce': nonce,
  }
}

async function pedir(metodo, ruta, datos) {
  const cuerpo = datos === undefined ? '' : JSON.stringify(datos)
  const headers = await cabecerasFirmadas(metodo, ruta, cuerpo)
  if (cuerpo) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${BASE}/api/asistente/${ruta}`, {
    method: metodo,
    headers,
    ...(cuerpo ? { body: cuerpo } : {}),
    signal: AbortSignal.timeout(120000),
  })
  const texto = await res.text()
  let json = null
  try {
    json = JSON.parse(texto)
  } catch {
    /* no es JSON (p. ej. el XRLAT) */
  }
  return { status: res.status, headers: res.headers, json, texto }
}

// Caso sintético: sólo datos inventados, sin nombres, documentos ni lugares reales.
const RELATO = {
  titulo: 'Amenaza individual en Mocoa',
  hechos:
    'Desconocidos amenazaron a una persona defensora de derechos humanos en el municipio de Mocoa.',
  fecha: '2026-01-15',
  departamento: 'Putumayo',
  municipio: 'Mocoa',
  personas: [{ id_persona: '1', nombre: 'N', apellido: 'N', sexo: 'S' }],
  grupos: [{ id_grupo: '1', nombre_grupo: 'SIN INFORMACIÓN' }],
  actos: [
    {
      agresion: 'PERSECUCIÓN POLÍTICA',
      agresion_particular: 'B45: AMENAZA INDIVIDUAL (VPS - Persecución Política)',
      id_victima_individual: '1',
      id_presunto_grupo_responsable: '1',
    },
  ],
}

const TEXTO_NOTAS =
  'Apunten: una persona defensora recibió una llamada de amenaza desde el número 300 123 4567 ' +
  'y le pidieron abandonar la vereda. El hecho ocurrió en enero de 2026 en el municipio de Mocoa.'

async function main() {
  const t0 = performance.now()
  console.log(`Asistente en el sitio — ${BASE}\n documentador: ${CUENTA.address}\n`)

  // 1. El proxy exige la firma del documentador (o avisa que el agente no está
  // configurado en el servidor; en ese caso no vale la pena seguir).
  const sinFirma = await fetch(`${BASE}/api/asistente/health`).catch(() => null)
  if (!sinFirma) {
    fail(`el sitio no responde en ${BASE}`)
    process.exit(summary(t0) > 0 ? 1 : 0)
  }
  const cuerpoSinFirma = await sinFirma.text()
  if (sinFirma.status === 401) {
    ok('asistente sin firma → 401')
  } else if (sinFirma.status === 503 && cuerpoSinFirma.includes('agente_no_configurado')) {
    fail(
      'el sitio no tiene configurado el agente (SIVEL3AGENT_API_URL / SIVEL3_MESSAGES_PRIVATE_KEY)',
    )
    process.exit(summary(t0) > 0 ? 1 : 0)
  } else {
    fail(`sin firma: esperaba 401, recibí ${sinFirma.status}`)
  }

  // 2. Health firmado y rol de documentador.
  const salud = await pedir('GET', 'health')
  if (salud.status === 200 && salud.json?.ok) ok(`health del asistente (db=${Boolean(salud.json.db)})`)
  else if (salud.status === 403 && salud.json?.code === 'no_documenter')
    fail(`la billetera ${CUENTA.address} no está en DOCUMENTER_WALLETS`)
  else fail(`health firmado: esperaba 200 {ok:true}, recibí ${salud.status} ${salud.json?.code || ''}`)

  // 3. Notas propias → candidato anonimizado.
  const notas = await pedir('POST', 'candidato', {
    texto: TEXTO_NOTAS,
    origen: 'notas',
    consentimiento: true,
    relatos: [RELATO],
  })
  if (notas.status === 201 && notas.json?.candidato_id) {
    ok(`notas guardadas como candidato #${notas.json.candidato_id}`)
    if (notas.json.anonimizado === true) ok('notas anonimizadas antes de guardar')
    else fail('el candidato de notas debía quedar anonimizado')
  } else fail(`notas: esperaba 201 con candidato_id, recibí ${notas.status} ${notas.json?.code || ''}`)

  // 4. Notas sin consentimiento → rechazo.
  const sinConsentimiento = await pedir('POST', 'candidato', {
    texto: TEXTO_NOTAS,
    origen: 'notas',
    relatos: [RELATO],
  })
  if (sinConsentimiento.status === 422 && sinConsentimiento.json?.code === 'sin_consentimiento')
    ok('notas sin consentimiento → 422 sin_consentimiento')
  else fail(`notas sin consentimiento: esperaba 422, recibí ${sinConsentimiento.status}`)

  // 5. XRLAT del caso propuesto.
  const xml = await pedir('POST', 'xrlat', { relatos: [RELATO] })
  if (xml.status === 200 && xml.texto.includes('<relatos>') && xml.texto.includes('<relato>'))
    ok('XRLAT con el relato')
  else fail(`XRLAT: esperaba 200 con <relato>, recibí ${xml.status} ${xml.json?.code || ''}`)

  // 6. URL de una noticia → ingesta y texto limpio.
  const ing = await pedir('POST', 'ingesta', { url: URL_NOTICIA })
  const ingestaId = ing.json?.ingesta_id
  if ((ing.status === 200 || ing.status === 202) && ingestaId)
    ok(`ingesta #${ingestaId} ${ing.status === 202 ? 'en cola' : 'ya descargada'}`)
  else fail(`ingesta: esperaba 200/202 con ingesta_id, recibí ${ing.status} ${ing.json?.code || ''}`)

  let dto = ing.json
  let estado = dto?.estado
  let espera = 2
  const limite = Date.now() + ESPERA_INGESTA_MS
  while (ingestaId && !['listo', 'sin_texto', 'error'].includes(estado) && Date.now() < limite) {
    await sleep(Math.min(10, Math.max(1, espera)) * 1000)
    const sondeo = await pedir('GET', `ingesta/${ingestaId}`)
    if (sondeo.status !== 200) {
      fail(`sondeo de la ingesta: ${sondeo.status}`)
      break
    }
    espera = Number(sondeo.headers.get('retry-after') || 2)
    dto = sondeo.json
    estado = dto?.estado
  }

  if (estado === 'listo') {
    ok(`ingesta #${ingestaId} lista (${dto.cleaner_version || 'limpieza automática'})`)
    if (dto.texto_automatico && dto.texto_automatico.length > 0)
      ok(`texto limpio disponible (${dto.texto_automatico.length} caracteres)`)
    else fail('la ingesta lista no trae texto limpio')
  } else {
    const avisos = (dto?.avisos || [])
      .map((a) => a?.mensaje || a?.code || '')
      .filter(Boolean)
      .join('; ')
    fail(`ingesta sin texto útil: estado ${estado}${avisos ? ` (${avisos})` : ''}`)
  }

  // 7. Motor del sitio: extrae el caso de las notas (no persiste el texto).
  if (CON_MODELO) {
    const ext = await pedir('POST', 'extraer', {
      texto: TEXTO_NOTAS,
      origen: 'notas',
      fuente: { url: 'notas:e2e' },
    })
    if (ext.status === 200) {
      ok(`motor ${ext.json?.modelo} respondió en ${ext.json?.duracion_ms} ms`)
      if (Array.isArray(ext.json?.relatos)) ok(`caso propuesto: ${ext.json.relatos.length} relato(s)`)
      else fail('la extracción no devolvió relatos')
    } else if (ext.status === 504 || ext.json?.code === 'agente_tiempo')
      fail('la extracción superó el tiempo del proxy (504 agente_tiempo)')
    else fail(`extracción: esperaba 200, recibí ${ext.status} ${ext.json?.code || ''}`)
  } else {
    console.log('  [SKIP] extracción del modelo (E2E_ASISTENTE_MODELO=0)')
  }

  // 8. Limpieza: la ingesta se borra; la fuente cacheada se conserva.
  if (ingestaId) {
    const borrada = await pedir('DELETE', String(ingestaId))
    if (borrada.status === 200 || borrada.status === 204) ok(`ingesta #${ingestaId} eliminada`)
    else console.log(`  [INFO] no se pudo borrar la ingesta #${ingestaId} (${borrada.status})`)
  }

  process.exit(summary(t0) > 0 ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
