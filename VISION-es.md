# Visión: SIVeL 3: un protocolo para testimoniar éticamente la violencia política

> *"Porque yo, el Señor, amo la justicia; aborrezco el robo y la iniquidad"* — **Isaías
> 61:8**

## 1. Principios operativos aplicados a SIVeL 3

SIVeL 3 adopta los cuatro principios de Javier Giraldo tal como se exponen en
`PRINCIPLES.md` (`PRINCIPIOS.md`), los aplica a este proyecto como se describe
abajo y añade un quinto principio del operador.

- **Máxima accesibilidad**: la información sobre violaciones de derechos humanos
  pertenece a las víctimas y a la sociedad. El acceso básico debe ser gratuito y
  abierto: el mapa y sus conteos son siempre gratuitos; el público anónimo tiene
  cuotas diarias gratuitas de fichas de caso, con billetera las fichas de caso se
  pagan con créditos, y las víctimas acreditadas acceden a sus casos sin cuotas.
  El acceso estructurado, masivo o automatizado se financia con créditos. El código
  fuente de SIVeL está licenciado bajo ISC y los datos bajo CC BY o dominio público.
- **Confidencialidad de las fuentes**: la reserva de fuentes aplica a las fuentes
  directas (testimonios, víctimas, organizaciones y notas ciudadanas). La fuente periodística de un
  caso no está sujeta a esta reserva, salvo cuando involucra a un periodista
  local o comunitario en riesgo. Ver
  [Prácticas de seguridad](ARCHITECTURE.md#security-practices).
- **No comercialización de los datos de las víctimas**: los ingresos provienen de
  servicios institucionales y créditos, no de la venta de información.
- **Alineación con el Derecho Internacional Humanitario Consuetudinario**: la
  clasificación sigue el marco conceptual de Noche y Niebla hasta 2026.
- **Corresponsabilidad social en el sostenimiento de la memoria** (principio del
  operador, no de Giraldo): la memoria de la violencia política es un bien común
  que pertenece a las víctimas y a la sociedad. Su sostenimiento no debe recaer
  únicamente en un operador ni en donantes externos; la sociedad
  (investigadores, instituciones, ciudadanos) tiene la responsabilidad de
  contribuir a que el sistema que la custodia siga existiendo. SIVeL 3 debe
  facilitar esa corresponsabilidad con mecanismos de financiación accesibles,
  transparentes y proporcionales a la capacidad de cada actor, sin que el acceso
  básico a la información deje de ser gratuito para víctimas y público general.

## 2. Resumen

SIVeL 3 es un protocolo Web3 diseñado para transformar la documentación ética de
la violencia política. Opera desde **https://sivel.xyz** y se sostiene con un
modelo híbrido que combina donaciones, servicios de valor agregado mediante un
sistema de créditos y un mercado de prealertas donde los ciudadanos compran y
mejoran alertas generadas por IA.
Las operaciones iniciales se pagan con un fondo personal del operador hasta que
el modelo alcance ingresos sostenibles o el fondo se agote.

Los ciudadanos pueden proponer prealertas, y un agente de IA operado por Pasos de
Jesús monitorea fuentes públicas para detectar posibles violaciones de derechos
humanos y analiza las propuestas ciudadanas. Testigos ciudadanos verifican y
mejoran esas alertas y son recompensados por sus contribuciones; investigadores
profesionales obtienen una vía a datos valiosos; y un registro inmutable de
eventos se certifica en la blockchain de Celo.

## 3. Actores y roles del ecosistema

### 3.1 Roles comunitarios

- **Público general (sin billetera)**: explora el mapa libremente (el zoom y el
  desplazamiento no se limitan). Sin billetera tiene cupos diarios limitados para
  cambios de filtro y detalles de caso mientras siga anónimo; al agotarse
  cualquiera de los dos cupos, el sitio pide una billetera. Sin créditos.
- **Público general (con billetera sin verificar)**: acceso completo con una
  cuota mensual gratuita de créditos; no puede comprar créditos (comprar créditos
  requiere verificación en learn.tg).
- **Público general (con billetera verificada)**: acceso completo con un bono de
  bienvenida de créditos y una cuota mensual gratuita de créditos; puede comprar
  créditos al precio de su banda de ingreso.
- **Ciudadanos (denunciantes)**: cualquier billetera, verificada o no, puede
  proponer prealertas (para preservar el reporte anónimo); comprar una prealerta
  con créditos y recibir recompensas en USDT requiere verificación en learn.tg.
  Navegan las prealertas disponibles, compran acceso a una prealerta con créditos,
  investigan el evento con sus propias fuentes, mejoran la prealerta con
  información verificada (fotos, ubicación exacta, testimonios y otras fuentes
  periodísticas) y la envían como **alerta ciudadana**. Si un documentador verifica la alerta
  (puntaje 2–5), el ciudadano recibe una recompensa en USDT del fondo regional;
  si no hay USDT en el fondo, recibe el equivalente en créditos. También pueden
  enviar prealertas directas si tienen información de primera mano sobre un caso
  que el agente de IA no encontró. Una propuesta (URL o notas) cuesta créditos
  por el análisis automático; si el agente falla o el caso ya está duplicado se
  devuelven los créditos, si no se encuentra ningún caso no se devuelven y se
  ofrece una apelación al operador. Cuando la prealerta no está duplicada, el
  autor tiene una ventana de prioridad para adquirirla antes de que pase al
  mercado.
- **Víctimas o familiares**: primero deben verificarse en learn.tg; luego pueden
  **registrarse** y **reclamar un caso** que ya existe (ya publicado por Noche y
  Niebla) y reunirse con un documentador o validador para que se verifique. La
  acreditación se vincula al registro de la persona víctima en la base de datos
  de casos. Al hacerlo pueden recibir apoyo del fondo de víctimas en USDT cuando
  haya disponibilidad; si el fondo es insuficiente en el momento de la
  acreditación, esperan en una cola hasta que haya disponibilidad. Sus billeteras
  quedan registradas para posibles donaciones a su caso y para futuras
  reparaciones o asistencia sin tener que mantener su información personal en
  línea. Si la seguridad o la privacidad lo requieren, pueden pedir que el nombre
  de la víctima se anonimice en los casos publicados en sivel.xyz (de forma
  permanente o temporal). **Las víctimas acreditadas tienen acceso gratuito al
  detalle de todos los casos donde figuren como víctimas, sin cuota y sin
  créditos.**

### 3.2 Roles operativos

- **Agente de IA (sivel3agent)**: componente externo operado por Pasos de Jesús;
  se ejecuta de forma local y segura. Monitorea fuentes públicas (noticias, RSS,
  APIs) para detectar posibles violaciones de derechos humanos y también analiza
  propuestas ciudadanas (URL o notas) para armar un caso cuando sea posible.
  Genera prealertas (informes JSON estructurados siguiendo la metodología SIVeL y
  el marco conceptual de Noche y Niebla) y las publica en sivel.xyz como
  elementos de dominio público.
- **Documentadores**: investigan alertas ciudadanas, las convierten en casos
  estructurados y participan en la revisión por pares. Su rol depende de su
  trabajo efectivo en la plataforma, no sólo de la confianza. Los documentadores
  también compran prealertas del mercado general con créditos en las mismas
  condiciones que cualquier otra billetera; su compensación como documentadores es
  separada. Reciben una cuota mayor de créditos mensuales más una compensación en
  USDT de su fondo regional. El pago por caso depende de si el documentador parte
  de una alerta para convertirla en precaso o de una prealerta, y el pago mensual
  tiene como tope el estipendio; estos son parámetros definidos en
  `doc/design.md`. Esto es separado de los créditos que pagan los ciudadanos para
  armar una prealerta desde una URL o un caso. Si el fondo regional no tiene
  USDT, los documentadores reciben el equivalente en créditos.
- **Validadores regionales de publicación** (por ejemplo, el Banco de Datos de
  Violencia Política del CINEP en Colombia): una organización de derechos humanos
  reconocida de la región que realiza la auditoría final para su región,
  certifica casos en la blockchain y puede publicar una publicación periódica con
  los casos. Mantiene su propio sistema de información interno con acceso privado
  completo a todos los datos de su región. También ayuda a autenticar víctimas y
  a sus familiares cuando es necesario.

### 3.3 Roles profesionales y financiadores

- **Usuarios profesionales** (investigadores, periodistas, empresas de seguridad,
  instituciones): acceden a la base de datos de casos y a herramientas
  especializadas mediante un **sistema de créditos**. Compran créditos a un
  precio que depende de su país y rol.
- **Donantes**: donan USDT para documentar casos en regiones específicas o como
  micro-reparaciones a víctimas registradas en la plataforma. Reciben
  reconocimiento y créditos de cortesía.

**Acceso por API:** el acceso por API no se ofrece actualmente. Está reservado
para desarrollo futuro; investigadores o instituciones que necesiten acceso
automatizado o masivo pueden escribir a info@pasosdeJesus.org para conversar
sobre sus necesidades y posibles acuerdos.

## 4. Mercado de prealertas

Las prealertas provienen de los ciudadanos (propuestas por URL o notas) y del
agente de IA externo (descrito en §3.2). Los usuarios navegan las prealertas en
un mapa interactivo; para acceder a los detalles completos todos, incluidos los
documentadores, pagan en créditos. Los ciudadanos pueden:

1. enviar una propuesta para análisis de prealerta; cuando se encuentra un caso y
   no está duplicado, el autor tiene una ventana de prioridad para adquirirla
   antes de que entre al mercado general de prealertas;
2. comprar una prealerta en el mercado general o adquirir la propia durante la
   ventana de prioridad, investigar el evento, mejorar la alerta y enviarla como
   **alerta ciudadana**. Si un documentador la verifica (puntaje 2–5), el
   ciudadano recibe una recompensa en USDT del fondo regional (o el equivalente
   en créditos si no hay suficiente USDT en el fondo).

```mermaid
flowchart TD
    P[Propuesta ciudadana: URL o notas] --> A[Análisis IA]
    A -->|El agente falla o duplicado| R[Créditos devueltos]
    A -->|No se encuentra caso| O[Sin devolución, apelación al operador]
    A -->|Se encuentra caso| D[Prealerta privada: prioridad del autor]
    G[Agente de IA externo] --> M[Mercado público de prealertas]
    D -->|El autor compra durante la prioridad| S[Prealerta reservada]
    D -->|Vence la ventana o el autor libera| M
    M -->|Cualquier billetera compra con créditos| S
    S -->|El comprador investiga y envía| C[Alerta ciudadana]
    C -->|Documentador puntaje 0| X[Rechazada]
    C -->|Documentador puntaje 2–5| V[Alerta verificada]
    V --> W[Recompensa del fondo regional: USDT o créditos]
    V --> U[Alerta publicada]
```

Los precios están en `doc/design.md`, sujetos a cambios.

## 5. Modelo financiero y distribución de ingresos

Los créditos se compran con USDT, se reciben mensualmente como cuota gratuita y
se ganan por contribuciones. Cada operación tiene un costo medido por el recurso
que consume y sólo se cobra si tiene éxito; la tabla concreta, los precios y las
devoluciones están en `doc/design.md`.

**Las donaciones regionales** están reservadas para pagar las alertas ciudadanas
de la región y los estipendios de los documentadores de esa región. De cada
donación, cuando el backend la verifica, **10% se devuelve como cashback al
donante en SLEARN** y **90% va al fondo de la región**. Cada fondo regional tiene
dos fuentes de ingreso: 90% de sus donaciones regionales y su parte del 30% de
los ingresos por compra de créditos; y dos salidas: recompensas por alertas
ciudadanas verificadas y estipendios/compensación para sus documentadores. Los
fondos regionales viven en el contrato de donaciones regionales, con saldos
separados por región.

Los porcentajes de la siguiente tabla se aplican a **lo que se recauda por
comprar créditos** (y, cuando existan, por suscripciones): es el dinero nuevo que
entra a sivel.xyz. **No** se aplican a las donaciones regionales ni a la reserva
SLEARN. Comprar una prealerta, una ficha de caso o una exportación consume
créditos que ya se compraron; no vuelve a distribuir dinero.

| Destinatario | Porcentaje de las compras de créditos | Notas |
| :---- | :---- | :---- |
| **Banco de Datos del CINEP** | 20% | Acceso a datos, marco conceptual, proceso interno. Sujeto a que siga produciendo información y manteniendo sus principios éticos. |
| **Pasos de Jesús (operador)** | 30% | Tope de **$1,500 USD por mes**. Operación, desarrollo, hosting, agente de IA, capital semilla. |
| **Fondos regionales** | 30% | Saldos separados dentro del contrato de donaciones regionales; cada uno recibe su parte de este 30% más el 90% de sus donaciones regionales y paga recompensas por alertas ciudadanas y estipendios/compensación de documentadores. |
| **Fondo de Restauración (víctimas)** | 10% | Bono de bienvenida, reparaciones, eventos conmemorativos, reforestación de memoria. |
| **Fondo de Iglesias** | 10% | Iglesias pacifistas verificadas (por medio de learn.tg). |

**Mecanismo de tope:** si el 30% del ingreso mensual por créditos para PdJ supera
los $1,500 USD, el excedente se distribuye equitativamente entre el Fondo de
Restauración, el Fondo de Iglesias y cada fondo regional activo.

**Ajustes:** Pasos de Jesús puede cambiar los porcentajes para atender
preocupaciones operativas, éticas o legales, informando a todos los usuarios de
la plataforma.

**Licencia de datos:** los casos procedentes del Banco de Datos del CINEP tienen
licencia **Creative Commons Attribution (CC BY)**. La información procedente de
usuarios del sistema y del agente de IA es de **dominio público**.

La parte del **Fondo de Iglesias** va a la billetera del fondo de iglesias de
learn.tg; el directorio de iglesias, la verificación y las reglas de reparto
pertenecen a learn.tg.

La parte del **Fondo de Restauración** va a la billetera administrada por el
sistema. Los detalles técnicos están en `doc/design.md`.

## 6. Sostenibilidad

- **Comprar créditos con USDT será la entrada real de dinero.** Comprar créditos
  requiere verificación en learn.tg, que proporciona la banda de ingreso usada
  para tarifarlos; una billetera sin verificar conserva el acceso gratuito y sus
  créditos mensuales gratuitos, sin tarifa de compra. Los requisitos operativos
  para habilitar las compras están documentados en `doc/design.md` y
  `doc/environments.md`.
- **El precio de compra del crédito varía según la banda de ingreso** publicada
  por learn.tg, de modo que los países de menores ingresos pagan menos y
  **Colombia es el precio de referencia**. Las operaciones cuestan los mismos
  créditos en todo el mundo y las recompensas mantienen su carácter de incentivo.
  La fórmula exacta y los valores vigentes están en `doc/design.md`.
- **El operador financia sivel.xyz con un fondo personal** hasta que el modelo
  alcance ingresos sostenibles o el fondo se agote.

## 7. Escalabilidad

Este mecanismo descentralizado de financiación híbrida es inherentemente
escalable. A medida que el proyecto crece, se pueden añadir nuevas regiones,
permitiendo que el sistema se expanda orgánicamente donde haya necesidad de
testimonio ético y apoyo comunitario.

**Uso:** al iniciar en una nueva región, el operador del servicio (Pasos de
Jesús) puede cumplir inicialmente el rol de documentador mientras surgen
documentadores locales.

## 8. Métricas de éxito

- **Integridad del sistema**: 1 Validador Regional y al menos 3 Documentadores
  incorporados (de los cuales al menos 1 es de la Red de Bancos de Datos en
  Colombia).
- **Efectividad del agente de IA**: el agente produce consistentemente
  prealertas relevantes que conducen a alertas ciudadanas verificadas.
- **Participación ciudadana**: un número creciente de ciudadanos activos que
  proponen, compran, investigan y mejoran prealertas.
- **Registro inmutable**: un flujo constante de casos documentados certificados
  en la blockchain.
- **Sostenibilidad**: el modelo de pago por investigador genera ingresos
  suficientes para cubrir costos operativos, hardware, recompensas por alertas
  ciudadanas y estipendios de documentadores.
- **Donaciones a víctimas**: las víctimas reciben el bono de bienvenida.
- **Funcionalidad de la plataforma**: toda la funcionalidad central implementada
  y operando en producción en sivel.xyz.
- **Ingreso recurrente**: suscripciones activas, retención.
- **Costo por caso documentado**: para saber si el modelo es sostenible o sólo
  no deficitario.

---

**Actualizado:** 2026-12-17
**Estado:** Borrador.
