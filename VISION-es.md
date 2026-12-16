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
  desplazamiento nunca se limitan). Sin billetera tiene cupos diarios limitados para
  cambios de filtro y detalles de caso mientras siga anónimo; al agotarse cualquiera de
  los dos, el sitio pide una billetera. Sin créditos.
- **Público general (con billetera)**: todo el mapa, los detalles de caso y la cuota
  gratuita mensual de créditos. Acceso completo con créditos.
- **Ciudadanos (denunciantes)**: navegan por las pre-alertas disponibles,
  compran acceso a una pre-alerta con créditos, investigan el evento con sus
propias fuentes, mejoran la pre-alerta con información verificada (fotos,
ubicación exacta, testimonios) y la envían como **alerta ciudadana**. Si se
verifica, reciben una recompensa en créditos del fondo de alertas y
documentadores (sujeto a disponibilidad). También podrán enviar alertas directas (planificado, aún no implementado)
sin pasar por una pre-alerta si tienen información de primera mano sobre un caso
no descubierto por el agente de IA. Una propuesta (URL o notas) paga créditos por
el análisis automático; si el agente falla o el caso ya está duplicado se
devuelven los créditos, si no se encuentra un caso no se devuelven y se ofrece
apelación al operador. Cuando se encuentra un caso, el autor tiene una ventana de
prioridad para adquirirlo antes de que pase al mercado.
- **Víctimas o familiares**: pueden **registrarse** y **reclamar un caso**
  existente (ya publicado por el Banco de Datos) y entrevistarse con un
documentador o validador para verificarlo. La acreditación se vincula al registro
de la persona víctima en la base de datos de casos. Al hacerlo, pueden recibir apoyo
del fondo de víctimas en USDT cuando haya disponibilidad (el bono de bienvenida en
créditos está pendiente de definición); si no alcanza en
el momento de la acreditación, quedan en cola hasta que haya disponibilidad. Sus
billeteras quedan registradas para posibles donaciones a su caso, y futuras
reparaciones o asistencia sin necesidad de mantener su información personal en
línea. Si por seguridad o privacidad lo prefieren, pueden solicitar que el nombre
de la víctima sea anonimizado en sivel.xyz (permanente o temporalmente). **Las
víctimas acreditadas tienen gratis el detalle de todos los casos donde figuren
como víctimas, sin cuota y sin créditos; las compras y demás operaciones se cobran
normalmente.**

### 3.2 Roles operativos

- **Agente de IA**: monitorea fuentes públicas (noticias, RSS, APIs) para
  detectar posibles violaciones de derechos humanos. Genera **pre-alertas**
(informes estructurados en JSON siguiendo la metodología SIVeL y el marco
conceptual del Banco de Datos) y las publica en una sección de sivel.xyz.
- **Documentadores**: investigan alertas ciudadanas, las transforman en casos
  estructurados y participan en la revisión por pares. **Su rol depende de su
trabajo efectivo en la plataforma**, no sólo de la confianza o de un token.
Reciben **créditos mensualmente** y, si hay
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
la sección correspondiente de sivel.xyz.
4. **Verifica duplicados** consultando la base de datos existente, asegurando
   que no se publiquen pre-alertas redundantes.

**Mercado de pre-alertas:** los ciudadanos pueden enviar una propuesta para análisis,
adquirir la pre-alerta del autor durante una ventana de prioridad, comprar una
pre-alerta en el mercado general y recibir una recompensa por alerta verificada
(siempre incentivo, nunca ingreso: cada compra paga más de lo que cobra). Los precios
vigentes son parámetros operativos documentados en `doc/design.md`.

Los ciudadanos navegan por las pre-alertas disponibles en un mapa interactivo.
Para acceder a los detalles completos, pagan en créditos. Tras la compra,
investigan, mejoran y envían la pre-alerta como alerta ciudadana. Si un
Documentador verifica la alerta, el ciudadano recibe la recompensa en créditos.

## 5. Acceso graduado y créditos

SIVeL 3 usa un sistema de **créditos que se gastan por operación**. Los créditos
se compran con USDT, se reciben gratuitamente cada mes (cuota) y se ganan por
contribuciones (recompensas).

El acceso es graduado por niveles. El público general siempre puede ver el mapa y la
información básica; investigadores e instituciones usan un sistema de créditos para el
acceso estructurado, el acceso automatizado y las operaciones masivas. Las víctimas
acreditadas acceden gratis al detalle de todos los casos donde figuren como víctimas, sin
cuota y sin créditos; las compras y demás operaciones se cobran normalmente. La tabla
detallada de niveles y los cupos vigentes están en `doc/design.md`.

**Reglas del acceso:**

- **La noticia original es gratuita en su fuente** (por ahora, el Banco de Datos del
  CINEP). Lo que gasta créditos es el **acceso estructurado**: el caso con metadatos,
  filtros, agregados y exportación.
- **La fuente confidencial** (notas de ciudadanos, documentadores, testimonios directos)
  **nunca se revela**, ni siquiera a quien compra créditos o exporta.
- **La cuota gratuita mensual** existe porque el servicio cuesta. No es una barrera
  económica para el acceso básico; es una forma de sostenerlo.
- **Las víctimas acreditadas están exentas** de la cuota y de los créditos sólo en el
  detalle de los casos donde figuren como víctimas; las compras y demás operaciones se
  cobran normalmente.
- **Lo que nunca se limita es el mapa**: el zoom, el desplazamiento, los conteos y los
  agregados son gratuitos y sólo tienen tope de tasa; los límites diarios del anónimo son
  sobre cambios de filtro y detalles de caso, contados una vez cada uno, no por loseta ni
  por petición.
- **Al agotarse los límites del anónimo** el sitio pide una billetera: desde ahí las
  operaciones gastan los créditos gratuitos (que se recargan hasta 100 cuando la billetera
  vuelve a conectar tras un mes desde la última recarga y no se acumulan) o créditos
  comprados.

### Cómo se gastan los créditos (gas por operación)

Inspirado en el **gas de la EVM**: cada operación tiene un costo medido por el recurso que
consume, se paga por adelantado y **sólo se cobra si la operación prospera**. El detalle de
las operaciones, precios y devoluciones está en `doc/design.md`. Cada débito guarda la
regla aplicada y la versión de la tabla (como un *gas schedule* de la EVM); país y rol
pueden multiplicar el gas, no la unidad; sólo hay devoluciones por análisis de propuesta
fallido o duplicado, como se detalla en `doc/design.md`.

**País y rol.** La verificación de learn.tg puede informar el país y el rol del usuario
para que el precio de los créditos sea proporcional a su capacidad mientras se minimizan
los datos personales. El manejo actual de esa información está en `doc/design.md`.

**Compra de créditos.** Por ahora los créditos se compran con USDT; más adelante podrán
adquirirse mediante servicios de pago locales. Los créditos gratuitos, ganados o
aprobados se pueden gastar normalmente. Los detalles operativos de la compra, su
disponibilidad actual y sus bandas de precio están en `doc/design.md` y
`doc/environments.md`.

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

**Implementación:** el reparto se calcula sobre el ingreso por compra de créditos y los
fondos son manejados por el operador. El Fondo de Restauración y el Fondo de Iglesias
(5% cada uno) se financian con el diezmo unificado descrito abajo; los detalles técnicos
y los mecanismos vigentes están en `doc/design.md` y en los requerimientos
correspondientes.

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

- **La compra de créditos con USDT es la entrada de dinero real.** Los requisitos
  operativos para habilitar la compra están en `doc/design.md` y `doc/environments.md`.
- **El precio de compra del crédito varía según la banda de ingreso** que publica
  learn.tg, de modo que los países de menores ingresos pagan menos y **Colombia es el
  precio de referencia**. Las operaciones cuestan los mismos créditos en todo el mundo y
  las recompensas mantienen su carácter de incentivo. La fórmula exacta y los valores
  vigentes están en `doc/design.md`. **Ese USDT de la compra de créditos es lo que se
  reparte según la tabla de §6.**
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
