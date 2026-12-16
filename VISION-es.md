# Visión: SIVeL 3 — Un protocolo para testimoniar éticamente la violencia
política

## 1. Principios fundamentales

SIVeL 3 se rige por los principios formulados por el sacerdote Javier Giraldo:

- **Máxima accesibilidad**: la información sobre violaciones de derechos humanos
  pertenece a las víctimas y a la sociedad. Debe ser gratuita y abierta. El
código fuente está licenciado bajo ISC y los datos bajo CC BY. El público
general y las víctimas nunca pagan por acceder a los casos documentados.
- **Confidencialidad de las fuentes**: por seguridad personal.
- **No comercialización de los datos de las víctimas**: los ingresos provienen
  de servicios institucionales y préstamos, no de la venta de información.
- **Alineación con el Derecho Internacional Humanitario**: clasificación según
  el marco conceptual del Banco de Datos del CINEP hasta 2026.
- **Corresponsabilidad social en el sostenimiento de la memoria**
  (principio del operador, no de Giraldo): la memoria de la violencia política es un
  bien común que pertenece a las víctimas y a la sociedad. Su sostenimiento
  no debe recaer únicamente en el operador ni en donantes externos; la
  sociedad (investigadores, instituciones, ciudadanos) tiene la
  responsabilidad de contribuir a que el sistema que la custodia siga
  existiendo. SIVeL 3 debe facilitar esa corresponsabilidad con mecanismos
  de financiación accesibles, transparentes y proporcionales a la
  capacidad de cada actor, sin que el acceso básico a la información
  deje de ser gratuito para víctimas y público general.


Estos principios no son negociables y no dependen de ninguna institución. 
Son el fundamento ético de sivel.xyz en cualquier fase.

## 2. Resumen

SIVeL 3 es un protocolo Web3 diseñado para transformar la documentación 
ética de la violencia política. Opera desde **https://sivel.xyz** y 
se sostiene con un modelo híbrido que combina donaciones, servicios de 
valor agregado para usuarios institucionales, un sistema de créditos y un 
mercado de pre-alertas donde los ciudadanos compran y mejoran alertas 
generadas por IA. Las operaciones iniciales son financiadas con ingresos 
personales del operador hasta que el modelo alcance ingresos sostenibles.

El sistema permite que un **agente de IA** detecte eventos potenciales en
fuentes públicas, que ciudadanos testigos verifiquen y mejoren esas alertas, que
reciban recompensas por sus contribuciones, que investigadores profesionales
accedan a datos valiosos, y que se establezca un registro inmutable y
certificado en blockchain de los eventos en la red Celo.

**SIVeL 3 nunca cobra a las víctimas ni al público general por acceder a los
datos de casos.** La información sobre violaciones de derechos humanos pertenece
a las víctimas y a la sociedad; debe permanecer gratuita y abierta. Los usuarios
profesionales (investigadores, periodistas, empresas de seguridad, agencias
gubernamentales) que requieran acceso masivo pueden contribuir a la
sostenibilidad de la plataforma, recordando que no compartimos las fuentes de
información.

## 3. Actores y roles del ecosistema

### 3.1 Roles comunitarios

- **Público general (sin billetera)**: explora el mapa libremente (el zoom y el
  desplazamiento nunca se limitan). Sin billetera tiene cupos diarios mientras siga
  anónimo: hasta **5 cambios de filtro** y hasta **3 detalles de caso por día**; al
  agotarse cualquiera de los dos, el sitio pide una billetera. Sin créditos.
- **Público general (con billetera)**: todo el mapa (cada cambio de filtro cuesta 2
  créditos), los detalles de caso (16 al mes y luego 4 créditos cada uno) y la cuota
  gratuita de **100 créditos al mes**. Acceso completo con créditos.
- **Ciudadanos (denunciantes)**: navegan por las pre-alertas disponibles,
  compran acceso a una pre-alerta con créditos, investigan el evento con sus
propias fuentes, mejoran la pre-alerta con información verificada (fotos,
ubicación exacta, testimonios) y la envían como **alerta ciudadana**. Si se
verifica, reciben una recompensa en créditos del fondo de alertas y
documentadores (sujeto a disponibilidad). También pueden enviar alertas directas
sin pasar por una pre-alerta si tienen información de primera mano sobre un caso
no descubierto por el agente de IA.
- **Víctimas o familiares**: pueden **registrarse** y **reclamar un caso**
  existente (ya publicado por el Banco de Datos) y entrevistarse con un
documentador o validador para verificarlo. Al hacerlo, reciben **créditos** y,
si el fondo de víctimas alcanza, hasta **5 USDT**; si no alcanza en el momento
de la acreditación, quedan en cola hasta que haya disponibilidad. Sus billeteras
quedan registradas para posibles donaciones a su caso, y futuras reparaciones o
asistencia sin necesidad de mantener su información personal en línea. Si por
seguridad o privacidad lo prefieren, pueden solicitar que el nombre de la
víctima sea anonimizado en sivel.xyz (permanente o temporalmente). **Las
víctimas acreditadas tienen gratis el detalle de todos los casos donde figure
como víctima su `person_id`, sin cuota y sin créditos; las compras y demás
operaciones se cobran normalmente.**

### 3.2 Roles operativos

- **Agente de IA**: monitorea fuentes públicas (noticias, RSS, APIs) para
  detectar posibles violaciones de derechos humanos. Genera **pre-alertas**
(informes estructurados en JSON siguiendo la metodología SIVeL y el marco
conceptual del Banco de Datos) y las publica en una sección de sivel.xyz.
- **Documentadores**: investigan alertas ciudadanas, las transforman en casos
  estructurados y participan en la revisión por pares. **Su rol se define en
base de datos, no por SBT**, porque además de confianza depende de que hagan
trabajo efectivo en la plataforma. Reciben **créditos mensualmente** y, si hay
USDT en el fondo para ellos, también USDT (si no hay, no queda deuda alguna). Si
el sistema alcanza estabilidad financiera, recibirán un estipendio mensual en
lugar de pago por caso. En Colombia, los miembros de la Red de Bancos de Datos
ya están capacitados en el marco conceptual y solo necesitan registrarse para
ser preferidos para autenticar víctimas en su región.
- **Validadores regionales de publicación** (por ejemplo, el Banco de Datos de
  Violencia Política del CINEP en Colombia): una organización de derechos
humanos reconocida de la región que realiza la auditoría final para su región y
certifica casos en la blockchain de Celo. Mantiene su propio sistema de
información interno con acceso completo a todos los datos de su región. También
ayuda a autenticar víctimas y sus familiares cuando presentan una reclamación.

### 3.3 Roles profesionales y financiadores

- **Usuarios profesionales** (investigadores, periodistas, empresas de
  seguridad, instituciones): acceden a la base de datos de casos y herramientas
especializadas mediante un **sistema de créditos**. Compran créditos según su
país y rol.
- **Donantes**: donan USDT para documentar casos en regiones específicas o como
  micro-reparaciones a víctimas registradas en la plataforma. Reciben
reconocimiento y créditos de cortesía.

## 4. Agente de IA y mercado de pre-alertas

El agente de IA es una innovación central de SIVeL 3:

1. **Monitorea fuentes públicas** (RSS, ReliefWeb API, HRW, Amnistía, etc.) de
   forma gratuita.
2. **Detecta posibles eventos** usando un LLM pequeño.
3. **Genera pre-alertas** —informes estructurados en JSON siguiendo la
   metodología SIVeL y el marco conceptual del Banco de Datos— y las publica en
la sección correspondiente de sivel.xyz con certificación blockchain.
4. **Verifica duplicados** consultando la base de datos existente, asegurando
   que no se publiquen pre-alertas redundantes.

**Mercado de pre-alertas (precios en créditos):** la tabla completa de gasto está en
la sección 5. En el mercado: **enviar una propuesta 20 créditos** (análisis IA),
**adquirir la prealerta del autor en sus primeras 24 h 20 créditos** y **comprar una
prealerta en el mercado general 60 créditos**; **recompensa por alerta verificada
200–500 créditos** (siempre incentivo, nunca ingreso: cada compra paga más de lo que
cobra).

Los ciudadanos navegan por las pre-alertas disponibles en un mapa interactivo.
Para acceder a los detalles completos, pagan en créditos. Tras la compra,
investigan, mejoran y envían la pre-alerta como alerta ciudadana. Si un
Documentador verifica la alerta, el ciudadano recibe la recompensa en créditos.

## 5. Acceso graduado y créditos

SIVeL 3 usa un sistema de **créditos que se gastan por operación**. Los créditos
se compran con USDT, se reciben gratuitamente cada mes (cuota) y se ganan por
contribuciones (recompensas).

| Nivel | Acceso | Coste | Audiencia |
| :---- | :---- | :---- | :---- |
| **Víctima acreditada** | Completo a sus casos, sin cuota, sin créditos | $0 |
Víctimas y familiares verificados |
| **Público general (sin billetera)** | Mapa (zoom y desplazamiento libres) con **3 detalles de caso/día** y **5 cambios de filtro/día**; al pasar esos límites pide billetera | $0 |
Visitantes ocasionales |
| **Público general (con billetera)** | Mapa con cambios de filtro a **2 créditos** cada uno + cuota gratuita mensual de **100 créditos** (no acumulables) | $0 hasta agotar cuota | Registrados con billetera |
| **Investigador básico** (billetera verificada) | Cuota profesional + API |
Créditos comprados | Académicos, periodistas |
| **Profesional** (billetera verificada) | Cuota profesional ampliada + API
completa | Créditos comprados | ONGs, empresas de seguridad |
| **Institucional** (billetera verificada del representante) | Personalizado
(exportación masiva, soporte prioritario) | Créditos comprados | Gobiernos,
universidades |

**Reglas del acceso:**

- **La noticia original es gratuita en su fuente** (por ahora, el Banco de Datos
  del CINEP con URLs tipo `https://base.nocheyniebla.org/casos/<id>`). Lo que
gasta créditos es el **acceso estructurado**: el caso con metadatos, filtros,
agregados y exportación.
- **La fuente confidencial** (notas de ciudadanos, documentadores, testimonios
  directos) **nunca se revela**, ni siquiera a quien compra créditos o exporta.
- **La cuota gratuita mensual** existe porque el servicio cuesta. No es una
  barrera económica para el acceso básico; es una forma de sostenerlo.
- **Las víctimas acreditadas están exentas** de la cuota y de los créditos sólo en el
  detalle de los casos donde figure su `person_id`; las compras y demás operaciones se
  cobran normalmente.
- **Lo que nunca se limita es el mapa**: el zoom, el desplazamiento, los conteos y los
  agregados son gratuitos y sólo tienen tope de tasa; los límites diarios del anónimo son
  sobre **cambios de filtro** (5) y **detalles de caso** (3), contados una vez cada uno, no
  por loseta ni por petición.
- **Al agotarse los límites del anónimo** el sitio pide una billetera: desde ahí las
  operaciones gastan los 100 créditos gratuitos del mes (que no se acumulan: sin compras
  el saldo nunca supera 100) o créditos comprados.

### Cómo se gastan los créditos (gas por operación)

Inspirado en el **gas de la EVM**: cada operación tiene un costo medido por el recurso que
consume, se paga por adelantado y **sólo se cobra si la operación prospera**.

| Operación | Créditos | Qué incluye |
| --- | --- | --- |
| Mapa con filtros y agregados | **0** (tope de tasa) | vitrina pública; zoom y desplazamiento libres |
| Cambio de filtro (billetera) | **2** | después de los 5 cambios gratis al día sin billetera; sólo cuando cambia el filtro, no al desplazar ni al hacer zoom |
| Ficha de caso | **4** | fecha, ubicación, hechos, presuntos responsables, número de víctimas, actos con categoría y fuentes; después de la cuota gratuita mensual de la billetera (16, o 24 verificada) |
| Caso estructurado | **10** | lo anterior más los registros de víctima (filiación, sector social, profesión, rango de edad, sexo, orientación sexual, etnia, iglesia, organización, organización armada, vínculo de estado, hijos, anotaciones), víctimas colectivas, actos con presunto responsable, contexto y observaciones. Nombres sólo si la víctima no pidió anonimato; el documento no se publica |
| Exportar (JSON o XRLAT) | **50** | el caso estructurado serializado |
| Día de consulta | **300** | 24 h sin contar por caso (referencia: archivo de prensa del CINEP, COP 12.000/día) |
| API | **0,5 por llamada; 500 por 1.000** | acceso automatizado |
| Enviar propuesta (URL o notas) | **20** | análisis automático con el modelo de IA; se devuelve si el agente falla o el caso ya está duplicado, no se devuelve si sale `sin_caso` (que ofrece apelación al operador) |
| Adquirir prealerta del autor (24 h) | **20** | adicional a los 20 del análisis (40 total frente a 60 del mercado); prioridad de 24 h |
| Comprar una pre-alerta en el mercado | **60** | vista completa del caso propuesto |
| Revisión humana + prealerta | **100** | no reembolsable; si acepta, la prealerta queda comprada por quien pagó |
| Recompensa por alerta verificada | **200–500** | score 2–5; incentivo, no ingreso |

**Reglas del gas.** Cada billetera recibe **100 créditos gratis al mes** (no acumulables) y
sin compras su saldo nunca supera 100; las víctimas acreditadas están exentas sólo del
detalle de los casos donde figure su `person_id`; el débito se hace al
completar la operación y con una referencia idempotente; cada débito guarda la regla
aplicada y la **versión de la tabla** (como un *gas schedule* de la EVM); país y rol
multiplican el gas, no la unidad; no hay devoluciones, salvo el análisis de una propuesta
cuando falla el agente o el caso ya está duplicado. Los visitantes anónimos tienen sus
propios límites diarios sin créditos: **3 detalles de caso** y **5 cambios de filtro al
día**.

**País y rol.** learn.tg ya devuelve `countryId` (nacionalidad del pasaporte) en su
verificación; SIVeL 3 puede recibir el país y el multiplicador desde ahí. Hoy
`/api/verify` de SIVeL 3 descarta el país a propósito (minimización de datos), así que
habría que ampliarlo para los usuarios profesionales.

**Compra de créditos.** Por ahora con USDT (`/api/credits/purchase`, requiere
`CREDITS_TREASURY_ADDRESS`); está oculta (2026-12-14) y sólo la habilitan las billeteras
de `TEST_BUY_CREDITS` o la lista temporal `SIVEL3_PURCHASE_WALLETS` cuando está definida.
Los créditos gratuitos, ganados o aprobados se pueden gastar sin lista blanca. Más
adelante, adquisición de USDT con Nequi-Bancolombia a través de un servicio tercerizado.

**Exportación y licencia.** Los **casos** son CC BY y por eso se pueden exportar y copiar
(con la oración de que no cambie la licencia); el que no permite copiar es el **archivo de
prensa del CINEP**, que es otra cosa.

**Cambio de principio propuesto (2026-12-09).** La consulta intensiva se sostiene como un
museo: la sociedad colombiana aporta una **entrada simbólica** en créditos en vez de
depender sólo de la cooperación internacional, que se contrae. El dato sigue siendo CC BY y
el mapa básico gratuito; lo que se cobra es el servicio de consulta intensiva y las
operaciones profesionales. Esto matiza la regla «el público general nunca paga por acceder
a los casos» y queda a la aprobación del operador.

## 6. Modelo financiero y distribución de ingresos

Los porcentajes de la tabla se aplican a **lo que se recauda por compra de créditos**
(y, cuando existan, por suscripciones): es el dinero nuevo que entra a sivel.xyz. **No**
se aplican a las donaciones regionales ni a la reserva SLEARN. Las **donaciones
regionales** quedan reservadas para los estipendios de los documentadores de esa región
(decisión 2026-12-09), para no tomar de una región y llevarlo a otros fines; los saldos
por región son públicos. De cada donación, cuando el backend la verifica, **10% va a la
reserva SLEARN** y **90% al fondo de la región**; si el paso SLEARN no está disponible,
el 100% va al fondo regional.

En otras palabras: cada vez que alguien compra créditos con USDT, ese USDT se reparte
así — 20% al Banco de Datos del CINEP, 30% a Pasos de Jesús, etc. Comprar una prealerta,
una ficha, una exportación o un día de consulta consume créditos ya comprados; no vuelve
a repartir dinero.

| Destinatario | Porcentaje de la compra de créditos | Notas |
| :---- | :---- | :---- |
| **Banco de Datos del CINEP** | 20% | Acceso a datos, marco conceptual, proceso
interno. Sujeto a que siga produciendo información y manteniendo principios
éticos; sujeto a cambio. |
| **Pasos de Jesús (operador)** | 30% | Tope de **$1,500 USD por mes**.
Operación, desarrollo, hosting, agente de IA, capital semilla. |
| **Documentadores independientes** | 30% | Créditos mensuales. El USDT que además
reciban sale del fondo de su región (donaciones), no de este reparto. |
| **Fondo de Restauración (víctimas)** | 5% | Bono de bienvenida, reparaciones,
eventos conmemorativos, reforestación. |
| **Fondo de Iglesias** | 5% | Iglesias pacifistas verificadas (vía learn.tg). |
| **Reinversión** | 10% | Marketing, nuevas funcionalidades, hackathons. |

Cada fila es un porcentaje del **USDT recibido por compra de créditos** (100% = el
ingreso de esa compra). Las recompensas en créditos que recibe un ciudadano no son una
salida de dinero: son créditos que el sistema emite y que se gastan dentro de la
plataforma.

**Implementación:** el reparto se calcula sobre el ingreso por compra de créditos; el
USDT llega a la tesorería del proyecto (`CREDITS_TREASURY_ADDRESS`) y el operador lo
distribuye según la tabla. `SIVeL3RegionalDonationV2` mantiene el saldo de cada región
y `withdraw` lo libera al destino que el operador elija, pero **eso es dinero de
donaciones**, reservado a los estipendios de los documentadores de esa región. El Fondo
de Restauración y el Fondo de Iglesias (5% cada uno) están pendientes. Las recompensas a
ciudadanos (200–500 créditos por alerta verificada) se acreditan en el libro mayor, sin
transacción en cadena y sin tocar `SIVeL3RewardEscrow`.

**Mecanismo de tope:** si el 30% del ingreso mensual por créditos para PdJ supera los
$1,500 USD, el excedente se distribuye equitativamente entre el Fondo de
Restauración, el Fondo de Iglesias y cada contrato regional activo.

**Ajustes:** Pasos de Jesús puede cambiar los porcentajes para abordar
preocupaciones operativas, éticas o legales, informando a todos los usuarios de
la plataforma.

**Licencia de datos:** los casos procedentes del Banco de Datos del CINEP tienen
licencia **Creative Commons Attribution (CC BY)**. La información procedente de
usuarios del sistema y del agente de IA es de **dominio público**.

**Diezmo unificado:** el 10% de los ingresos por **compra de créditos y suscripciones**
se destina a iglesias verificadas (5%, a la billetera que learn.tg ya tiene como fondo de
iglesias) y al Fondo de Restauración (5%, a otra billetera manejada por el sistema), según
`PRINCIPLES.md`. Las donaciones regionales no entran en el diezmo: se quedan en la región,
para los estipendios de sus documentadores.

## 7. Sostenibilidad

- **La compra de créditos con USDT es la entrada de dinero real.**
  `CREDITS_TREASURY_ADDRESS` debe definirse antes de habilitar
`/api/credits/purchase`.
- **El precio de compra del crédito varía según la banda de ingreso** que publica
  learn.tg (`gniBand` + `bandCutsVersion`): el precio es `gniBandAverage ÷ 25.541,21` USDT
  por 100 créditos, redondeado a 0,05 y con piso 0,10, lo que con los datos de 2026-11 da
  0,10 · 0,15 · 0,35 · 1,00 · 2,75, y 3,05 sin verificar (10% sobre la banda más cara).
  `gniBandAverage` es el promedio de GNI de los países de la banda, así que SIVeL 3 nunca
  recibe el país ni el GNI exacto. El divisor es el promedio de la banda 4, elegido para que
  **Colombia pague 1,00 USDT por 100 créditos**, el precio de referencia de esta sección. Las operaciones cuestan los mismos créditos en todo el
  mundo y la recompensa sigue siendo 200–500 créditos. **Ese USDT de la compra de créditos
  es lo que se reparte según la tabla de §6.**
- **El ingreso por créditos entra al cálculo del diezmo** (5% iglesias, 5% Fondo
  de Restauración).
- **El operador financia sivel.xyz con sus ingresos personales** hasta que el
  modelo alcance ingresos sostenibles.

## 8. Escalabilidad

Este mecanismo descentralizado y de financiación híbrida es inherentemente
escalable. A medida que el proyecto crece, se pueden añadir nuevas regiones,
permitiendo que el sistema se expanda orgánicamente donde haya necesidad de
testimonio ético y apoyo comunitario.

**Uso:** al iniciar en una nueva región, el operador del servicio (Pasos de
Jesús) puede cumplir inicialmente el rol de documentador mientras surgen
documentadores locales.

## 9. Métricas de éxito

- **Integridad del sistema**: 1 Validador Regional y al menos 3 Documentadores
  incorporados (de los cuales al menos 1 es de la Red de Bancos de Datos en
Colombia).
- **Efectividad del agente de IA**: el agente genera consistentemente
  pre-alertas relevantes que conducen a alertas ciudadanas verificadas.
- **Participación ciudadana**: un número creciente de ciudadanos activos compra,
  investiga y mejora pre-alertas.
- **Registro inmutable**: flujo constante de casos documentados y certificados
  en Celo.
- **Sostenibilidad**: el modelo de pago por investigador genera ingresos
  suficientes para cubrir costos operativos, hardware y estipendios de
Documentadores.
- **Donaciones a víctimas**: las víctimas reciben las donaciones realizadas.
- **Funcionalidad de la plataforma**: toda la funcionalidad central implementada
  y operativa en producción en sivel.xyz.
- **Ingreso recurrente**: suscripciones activas, retención, churn.
- **Costo por caso documentado**: para saber si el modelo es sostenible o solo
  no deficitario.

---

**Creado:** 2026-12-09
**Estado:** Borrador para revisión del equipo. No publicar hasta que el operador
lo apruebe.
