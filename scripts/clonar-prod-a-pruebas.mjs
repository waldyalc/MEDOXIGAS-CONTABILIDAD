#!/usr/bin/env node
// Clona MEDOXIGAS-CONTABILIDAD (producción, solo lectura) en OXYMAT-PRUEBAS.
// No guarda ni imprime secretos: solo los lee en memoria desde /root/*.env.

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const PROD_REF_DEFECTO = "ljfdhrnvlsfaweuvnqxz";
const TEST_REF_DEFECTO = "xjwxnuwrjwymufvijbeg";
const NEXO_REF_PROHIBIDO = "qadkuyyysjwtbxbzgimn";
const TAMANO_LOTE = 200;
const CONCURRENCIA_STORAGE = 6;

const secretos = new Set();

function escribir(linea = "") {
  process.stdout.write(`${linea}\n`);
}

function escribirError(linea) {
  process.stderr.write(`${linea}\n`);
}

function registrarSecreto(valor) {
  if (typeof valor === "string" && valor.length > 8) {
    secretos.add(valor);
  }
}

function sanitizar(texto) {
  let limpio = String(texto ?? "");
  const valores = [...secretos].sort((a, b) => b.length - a.length);
  for (const secreto of valores) {
    limpio = limpio.split(secreto).join("[redacted]");
  }
  return limpio
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/sbp_[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[conninfo redacted]")
    .replace(/PGPASSWORD=\S+/gi, "PGPASSWORD=[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

function fallar(mensaje) {
  throw new Error(mensaje);
}

function ayuda() {
  escribir(`Uso: node scripts/clonar-prod-a-pruebas.mjs --confirm [--solo-datos] [--sin-storage]

Clona MEDOXIGAS-CONTABILIDAD (${PROD_REF_DEFECTO}, producción, 100% solo lectura)
sobre OXYMAT-PRUEBAS (${TEST_REF_DEFECTO}). La operación normal es destructiva en el destino.

Opciones:
  --confirm       Obligatorio. Sin esta bandera el script no toca nada y sale con código 1.
  --solo-datos    No aplica migraciones ni trunca/limpia el destino; inserta con ON CONFLICT DO NOTHING.
  --sin-storage   Omite buckets y archivos de Supabase Storage.

Credenciales (solo lectura en tiempo de ejecución, nunca impresas):
  producción:  ${process.env.PROD_ENV_FILE ?? "/root/.supabase.env"}
  pruebas:     ${process.env.TEST_ENV_FILE ?? "/root/.supabase-pruebas.env"}
  rutas sobrescribibles con PROD_ENV_FILE y TEST_ENV_FILE.

Guardas:
  · aborta si el destino es producción (${PROD_REF_DEFECTO}) o Nexo Contable (${NEXO_REF_PROHIBIDO});
  · aborta si origen y destino son el mismo proyecto;
  · verifica tablas/columnas de public antes de truncar;
  · apaga ecf_config.activo en el destino y reescribe URLs del logo al proyecto de pruebas;
  · sale con código distinto de cero si los conteos finales clave no coinciden.`);
}

function parseArgs(argv) {
  const conocidos = new Set(["--confirm", "--solo-datos", "--sin-storage", "--help", "-h"]);
  const desconocidos = argv.filter((arg) => !conocidos.has(arg));
  if (desconocidos.length > 0) {
    fallar(`argumentos no reconocidos: ${desconocidos.join(", ")}`);
  }
  const flags = new Set(argv);
  return {
    confirm: flags.has("--confirm"),
    soloDatos: flags.has("--solo-datos"),
    sinStorage: flags.has("--sin-storage"),
  };
}

function limpiarValorEnv(valor) {
  const recortado = valor.trim();
  if (recortado.startsWith('"') && recortado.endsWith('"') && recortado.length >= 2) {
    try {
      return JSON.parse(recortado);
    } catch {
      return recortado.slice(1, -1);
    }
  }
  if (recortado.startsWith("'") && recortado.endsWith("'") && recortado.length >= 2) {
    return recortado.slice(1, -1);
  }
  return recortado;
}

function parseLineaEnv(linea) {
  const limpia = linea.trim();
  if (!limpia || limpia.startsWith("#")) {
    return null;
  }
  const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(limpia);
  if (!match) {
    return null;
  }
  return { nombre: match[1], valor: limpiarValorEnv(match[2]) };
}

function parseEnvFile(ruta) {
  if (!existsSync(ruta)) {
    fallar(`no existe el archivo de credenciales requerido: ${ruta}`);
  }
  const valores = {};
  for (const linea of readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const entrada = parseLineaEnv(linea);
    if (entrada) {
      valores[entrada.nombre] = entrada.valor;
    }
  }
  return valores;
}

function primerValor(objeto, nombres) {
  for (const nombre of nombres) {
    const valor = objeto[nombre];
    if (typeof valor === "string" && valor.length > 0) {
      return valor;
    }
  }
  return null;
}

function valorObligatorio(valor, mensaje) {
  if (!valor) {
    fallar(mensaje);
  }
  return valor;
}

function qi(identificador) {
  return `"${String(identificador).replaceAll('"', '""')}"`;
}

function qname(esquema, tabla) {
  return `${qi(esquema)}.${qi(tabla)}`;
}

function sqlLiteral(valor) {
  return `'${String(valor).replaceAll("'", "''")}'`;
}

function dollarQuote(texto) {
  let tag = "";
  do {
    tag = `_clon_${randomBytes(8).toString("hex")}_`;
  } while (texto.includes(`$${tag}$`));
  return `$${tag}$${texto}$${tag}$`;
}

function assertReadOnlySql(sql) {
  const compacto = sql.trim().toLowerCase();
  if (!compacto.startsWith("select") && !compacto.startsWith("with") && !compacto.startsWith("explain")) {
    fallar("guarda de producción: solo se permiten consultas SELECT/WITH/EXPLAIN contra el origen");
  }
  const prohibido =
    /\b(insert|update|delete|truncate|alter|drop|create|grant|revoke|copy|vacuum|reindex|refresh|set)\b/i;
  if (prohibido.test(compacto)) {
    fallar("guarda de producción: la consulta de lectura contiene una palabra de escritura prohibida");
  }
}

async function managementRequest({ ref, token, method = "GET", ruta, body, timeoutMs = 120000 }) {
  let respuesta;
  try {
    respuesta = await fetch(`https://api.supabase.com/v1/projects/${ref}${ruta}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    fallar(`Management API ${method} ${ruta} en ${ref}: ${sanitizar(error instanceof Error ? error.message : error)}`);
  }

  const texto = await respuesta.text();
  let data = null;
  if (texto.trim()) {
    try {
      data = JSON.parse(texto);
    } catch {
      data = { raw: texto };
    }
  }
  if (!respuesta.ok) {
    fallar(`Management API ${method} ${ruta} en ${ref}: HTTP ${respuesta.status} ${sanitizar(texto)}`);
  }
  if (data && typeof data === "object" && data.error) {
    fallar(`Management API ${method} ${ruta} en ${ref}: ${sanitizar(data.error)}`);
  }
  return data;
}

function normalizarRows(data) {
  if (Array.isArray(data)) {
    return data;
  }
  if (data && typeof data === "object") {
    for (const clave of ["result", "results", "rows", "data"]) {
      if (Array.isArray(data[clave])) {
        return data[clave];
      }
    }
  }
  return [];
}

async function queryProject(project, sql, label) {
  if (project.readOnly) {
    assertReadOnlySql(sql);
  }
  const data = await managementRequest({
    ref: project.ref,
    token: project.token,
    method: "POST",
    ruta: "/database/query",
    body: { query: sql, read_only: project.readOnly ? true : undefined },
  });
  return normalizarRows(data, label);
}

function comandoDisponible(comando) {
  const resultado = spawnSync(comando, ["--version"], { stdio: "ignore" });
  return !resultado.error && resultado.status === 0;
}

function resumenErrorProceso(texto) {
  const lineas = String(texto ?? "")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean);
  const principal =
    lineas.find((linea) => /(?:^|\s)(ERROR|FATAL|PANIC):/.test(linea)) ?? lineas[0] ?? "error sin salida";
  return principal;
}

function runProcess(command, args, { input, env, timeoutMs = 180000, label = command } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(command, args, {
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const finish = (error, result) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    };
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error(`${label}: ${command} excedió ${timeoutMs} ms`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      finish(new Error(`${label}: no se pudo ejecutar ${command}: ${sanitizar(error.message)}`));
    });
    child.on("close", (code, signal) => {
      if (code === 0) {
        finish(null, { stdout, stderr });
        return;
      }
      const detalle = sanitizar(resumenErrorProceso(stderr || stdout || `señal ${signal}`));
      finish(new Error(`${label}: ${command} terminó con código ${code ?? signal}: ${detalle}`));
    });
    child.stdin.on("error", () => undefined);
    if (input !== undefined) {
      child.stdin.write(input);
    }
    child.stdin.end();
  });
}

function envPsql(password) {
  return {
    HOME: process.env.HOME ?? "/root",
    PATH: process.env.PATH ?? "",
    PGCONNECT_TIMEOUT: "20",
    PGPASSWORD: password,
  };
}

function numero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function arrayTexto(valor) {
  if (Array.isArray(valor)) {
    return valor.filter((item) => typeof item === "string");
  }
  if (typeof valor === "string" && valor.startsWith("{") && valor.endsWith("}")) {
    const interno = valor.slice(1, -1).trim();
    if (!interno) {
      return [];
    }
    return interno.split(",").map((item) => item.trim().replace(/^"|"$/g, ""));
  }
  return null;
}

async function listBaseTables(project, esquema) {
  const rows = await queryProject(
    project,
    `select table_name
     from information_schema.tables
     where table_schema = ${sqlLiteral(esquema)}
       and table_type = 'BASE TABLE'
     order by table_name`,
    `listar tablas ${esquema}`,
  );
  return rows.map((row) => String(row.table_name)).filter(Boolean);
}

function agruparColumnas(rows) {
  const mapa = new Map();
  for (const row of rows) {
    const tabla = String(row.table_name);
    if (!mapa.has(tabla)) {
      mapa.set(tabla, []);
    }
    mapa.get(tabla).push({
      nombre: String(row.column_name),
      orden: numero(row.ordinal_position),
    });
  }
  for (const columnas of mapa.values()) {
    columnas.sort((a, b) => a.orden - b.orden);
  }
  return new Map([...mapa.entries()].map(([tabla, columnas]) => [tabla, columnas.map((col) => col.nombre)]));
}

async function columnsByTable(project, esquema) {
  const rows = await queryProject(
    project,
    `select table_name, column_name, ordinal_position
     from information_schema.columns
     where table_schema = ${sqlLiteral(esquema)}
       and is_generated = 'NEVER'
     order by table_name, ordinal_position`,
    `listar columnas ${esquema}`,
  );
  return agruparColumnas(rows);
}

async function primaryKeysByTable(project, esquema) {
  const rows = await queryProject(
    project,
    `select kcu.table_name, kcu.column_name, kcu.ordinal_position
     from information_schema.table_constraints tc
     join information_schema.key_column_usage kcu
       on tc.constraint_name = kcu.constraint_name
      and tc.table_schema = kcu.table_schema
      and tc.table_name = kcu.table_name
     where tc.constraint_type = 'PRIMARY KEY'
       and tc.table_schema = ${sqlLiteral(esquema)}
     order by kcu.table_name, kcu.ordinal_position`,
    `listar llaves primarias ${esquema}`,
  );
  return agruparColumnas(rows);
}

async function tableExists(project, esquema, tabla) {
  const rows = await queryProject(
    project,
    `select to_regclass(${sqlLiteral(`${esquema}.${tabla}`)}) as reg`,
    `verificar tabla ${esquema}.${tabla}`,
  );
  return rows[0]?.reg !== null && rows[0]?.reg !== undefined;
}

async function columnExists(project, esquema, tabla, columna) {
  const rows = await queryProject(
    project,
    `select count(*)::bigint as total
     from information_schema.columns
     where table_schema = ${sqlLiteral(esquema)}
       and table_name = ${sqlLiteral(tabla)}
       and column_name = ${sqlLiteral(columna)}`,
    `verificar columna ${esquema}.${tabla}.${columna}`,
  );
  return numero(rows[0]?.total) > 0;
}

async function countRows(project, esquema, tabla) {
  const rows = await queryProject(
    project,
    `select count(*)::bigint as total from ${qname(esquema, tabla)}`,
    `contar ${esquema}.${tabla}`,
  );
  return numero(rows[0]?.total);
}

const prodEnvFile = process.env.PROD_ENV_FILE ?? "/root/.supabase.env";
const testEnvFile = process.env.TEST_ENV_FILE ?? "/root/.supabase-pruebas.env";
const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const authEnvFile = process.env.PRUEBAS_AUTH_ENV_FILE ?? path.join(repoRoot, ".env.pruebas");
const migrationsDir = path.join(repoRoot, "supabase", "migrations");

let args = { confirm: false, sinStorage: false, soloDatos: false };
let PROD_REF = PROD_REF_DEFECTO;
let TEST_REF = TEST_REF_DEFECTO;
let prod = { ref: PROD_REF, readOnly: true, token: "" };
let destino = { ref: TEST_REF, readOnly: false, token: "" };
let testDbPassword = null;
let psqlDisponible = false;
let usarPsqlDestino = false;
let conninfoDestino = "";

function esErrorConexionPsql(error) {
  const mensaje = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    mensaje.includes("could not connect") ||
    mensaje.includes("connection timeout") ||
    mensaje.includes("timeout expired") ||
    mensaje.includes("no route to host") ||
    mensaje.includes("network is unreachable") ||
    mensaje.includes("could not translate host name") ||
    mensaje.includes("name or service not known")
  );
}

async function ejecutarDestino(sql, label) {
  if (usarPsqlDestino) {
    try {
      await runProcess("psql", [conninfoDestino, "-X", "-q", "-v", "ON_ERROR_STOP=1"], {
        input: sql,
        env: envPsql(testDbPassword),
        timeoutMs: 240000,
        label,
      });
      return;
    } catch (error) {
      if (!esErrorConexionPsql(error)) {
        throw error;
      }
      usarPsqlDestino = false;
      escribir("Aviso: psql directo no conectó con el destino; se usará Supabase Management API para las escrituras");
    }
  }
  await queryProject(destino, sql, label);
}

async function ejecutarMigracionDestino(archivo, label) {
  await runProcess("psql", [conninfoDestino, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", archivo], {
    env: envPsql(testDbPassword),
    timeoutMs: 600000,
    label,
  });
}

function leerMigracionesLocales() {
  if (!existsSync(migrationsDir)) {
    return [];
  }
  return readdirSync(migrationsDir)
    .filter((archivo) => /^\d{14}_[a-z0-9_]+\.sql$/.test(archivo))
    .sort()
    .map((archivo) => ({
      archivo: path.join(migrationsDir, archivo),
      nombre: archivo.replace(/^\d{14}_/, "").replace(/\.sql$/, ""),
      version: archivo.slice(0, 14),
    }));
}

async function versionesMigracionesDestino() {
  const existe = await tableExists(destino, "supabase_migrations", "schema_migrations");
  if (!existe) {
    return { existe: false, versiones: [] };
  }
  const rows = await queryProject(
    destino,
    "select version from supabase_migrations.schema_migrations order by version",
    "leer historial de migraciones destino",
  );
  return { existe: true, versiones: rows.map((row) => String(row.version)).filter(Boolean) };
}

async function crearTablaMigracionesDestino() {
  await ejecutarDestino(
    `create schema if not exists supabase_migrations;
     create table if not exists supabase_migrations.schema_migrations (version text not null primary key);
     alter table supabase_migrations.schema_migrations add column if not exists statements text[];
     alter table supabase_migrations.schema_migrations add column if not exists name text;`,
    "crear historial de migraciones destino",
  );
}

async function intentarAplicarMigraciones() {
  const migraciones = leerMigracionesLocales();
  if (migraciones.length === 0 || !testDbPassword || !psqlDisponible) {
    return false;
  }
  const historial = await versionesMigracionesDestino();
  const tablasActuales = await listBaseTables(destino, "public");
  const versionesLocales = new Set(migraciones.map((migracion) => migracion.version));
  const desconocidas = historial.versiones.filter((version) => !versionesLocales.has(version));
  if (desconocidas.length > 0) {
    return false;
  }
  if (!historial.existe && tablasActuales.length > 0) {
    return false;
  }
  if (historial.existe && historial.versiones.length === 0 && tablasActuales.length > 0) {
    return false;
  }

  const aplicadas = new Set(historial.versiones);
  const pendientes = migraciones.filter((migracion) => !aplicadas.has(migracion.version));
  if (pendientes.length === 0) {
    return false;
  }

  await crearTablaMigracionesDestino();
  escribir(`Paso 1: aplicando ${pendientes.length} migraciones locales pendientes en el destino de pruebas`);
  for (const migracion of pendientes) {
    escribir(`  · ${migracion.version}_${migracion.nombre}`);
    await ejecutarMigracionDestino(migracion.archivo, `aplicar migración ${migracion.version}`);
    await ejecutarDestino(
      `insert into supabase_migrations.schema_migrations (version, name)
       values (${sqlLiteral(migracion.version)}, ${sqlLiteral(migracion.nombre)})
       on conflict (version) do nothing;`,
      `registrar migración ${migracion.version}`,
    );
  }
  return true;
}

async function estadoEsquemaPublico() {
  const [tablasProd, tablasDestino, columnasProd, columnasDestino] = await Promise.all([
    listBaseTables(prod, "public"),
    listBaseTables(destino, "public"),
    columnsByTable(prod, "public"),
    columnsByTable(destino, "public"),
  ]);
  return { columnasDestino, columnasProd, tablasDestino, tablasProd };
}

function diffEsquema(estado) {
  const tablasDestino = new Set(estado.tablasDestino);
  const tablasFaltantes = estado.tablasProd.filter((tabla) => !tablasDestino.has(tabla));
  const columnasFaltantes = [];
  for (const tabla of estado.tablasProd) {
    if (tablasFaltantes.includes(tabla)) {
      continue;
    }
    const prodCols = estado.columnasProd.get(tabla) ?? [];
    const destinoCols = new Set(estado.columnasDestino.get(tabla) ?? []);
    for (const columna of prodCols) {
      if (!destinoCols.has(columna)) {
        columnasFaltantes.push(`${tabla}.${columna}`);
      }
    }
  }
  return { columnasFaltantes, tablasFaltantes };
}

async function prepararEsquema() {
  let estado = await estadoEsquemaPublico();
  let diff = diffEsquema(estado);
  if ((diff.tablasFaltantes.length > 0 || diff.columnasFaltantes.length > 0) && !args.soloDatos) {
    const aplicadas = await intentarAplicarMigraciones();
    if (aplicadas) {
      estado = await estadoEsquemaPublico();
      diff = diffEsquema(estado);
    }
  }
  if (diff.tablasFaltantes.length > 0 || diff.columnasFaltantes.length > 0) {
    const partes = [];
    if (diff.tablasFaltantes.length > 0) {
      partes.push(`tablas faltantes: ${diff.tablasFaltantes.slice(0, 20).join(", ")}`);
    }
    if (diff.columnasFaltantes.length > 0) {
      partes.push(`columnas faltantes: ${diff.columnasFaltantes.slice(0, 20).join(", ")}`);
    }
    fallar(
      `el esquema de OXYMAT-PRUEBAS no coincide con producción (${partes.join("; ")}). ` +
        "Aplica primero las migraciones pendientes en el proyecto de pruebas y vuelve a correr el clonado.",
    );
  }
  escribir(`Paso 1: esquema public verificado (${estado.tablasProd.length} tablas de producción presentes en destino)`);
  return estado;
}

async function limpiarDestino() {
  if (args.soloDatos) {
    escribir("Paso 2/3: --solo-datos activo; se omite truncado de public y limpieza de auth");
    return;
  }
  const tablas = await listBaseTables(destino, "public");
  if (tablas.length > 0) {
    const lista = tablas.map((tabla) => qname("public", tabla)).join(", ");
    await ejecutarDestino(`truncate ${lista} restart identity cascade;`, "truncar tablas public destino");
  }
  if (await tableExists(destino, "auth", "users")) {
    await ejecutarDestino("truncate auth.users cascade;", "limpiar auth.users destino");
  }
  escribir(`Paso 2/3: destino limpiado (${tablas.length} tablas public truncadas; auth.users truncado con cascade)`);
}

function payloadDeLote(rows) {
  const payload = rows[0]?.payload;
  if (Array.isArray(payload)) {
    return payload;
  }
  if (typeof payload === "string") {
    const parseado = JSON.parse(payload);
    return Array.isArray(parseado) ? parseado : [];
  }
  return [];
}

async function leerLote({ project, esquema, tabla, columnas, orden, offset, limit }) {
  const listaColumnas = columnas.map(qi).join(", ");
  const ordenSql = orden.length > 0 ? `${orden.map(qi).join(", ")}, ctid` : "ctid";
  const rows = await queryProject(
    project,
    `select coalesce(jsonb_agg(to_jsonb(fila)), '[]'::jsonb) as payload
     from (
       select ${listaColumnas}
       from ${qname(esquema, tabla)}
       order by ${ordenSql}
       offset ${Math.max(0, Math.trunc(offset))}
       limit ${Math.max(1, Math.trunc(limit))}
     ) as fila`,
    `leer lote ${esquema}.${tabla}`,
  );
  return payloadDeLote(rows);
}

function conflictoAuth(tabla, pkDestino) {
  if (tabla === "users") {
    return "ON CONFLICT (id) DO NOTHING";
  }
  if (tabla === "identities" && pkDestino.length === 1 && pkDestino[0] === "id") {
    return "ON CONFLICT (id) DO NOTHING";
  }
  return "ON CONFLICT DO NOTHING";
}

function construirInsert({ esquema, tabla, columnas, rows, conflicto }) {
  const json = JSON.stringify(rows);
  const literal = dollarQuote(json);
  const columnasInsert = columnas.map(qi).join(", ");
  const columnasSelect = columnas.map((columna) => `datos.${qi(columna)}`).join(", ");
  const clausulaConflicto = conflicto ? `\n${conflicto}` : "";
  return `BEGIN;
SET LOCAL session_replication_role = 'replica';
INSERT INTO ${qname(esquema, tabla)} (${columnasInsert})
SELECT ${columnasSelect}
FROM jsonb_populate_recordset(NULL::${qname(esquema, tabla)}, ${literal}::jsonb) AS datos${clausulaConflicto};
COMMIT;
`;
}

async function insertarLote(opciones) {
  const sql = construirInsert(opciones);
  await ejecutarDestino(sql, `insertar lote ${opciones.esquema}.${opciones.tabla}`);
}

async function copiarTabla({ esquema, tabla, columnas, orden, conflicto, transformar }) {
  if (columnas.length === 0) {
    escribir(`  · ${esquema}.${tabla}: sin columnas copiables, omitida`);
    return { copiadas: 0, total: 0 };
  }
  const total = await countRows(prod, esquema, tabla);
  let copiadas = 0;
  let offset = 0;
  while (offset < total) {
    const rows = await leerLote({
      columnas,
      esquema,
      limit: TAMANO_LOTE,
      offset,
      orden,
      project: prod,
      tabla,
    });
    if (rows.length === 0) {
      break;
    }
    const rowsFinales = typeof transformar === "function" ? rows.map(transformar) : rows;
    await insertarLote({ columnas, conflicto, esquema, rows: rowsFinales, tabla });
    copiadas += rows.length;
    offset += rows.length;
  }
  escribir(`  · ${esquema}.${tabla}: ${copiadas}/${total} filas copiadas`);
  return { copiadas, total };
}

function interseccionColumnas(prodCols, destinoCols) {
  const prodSet = new Set(prodCols);
  return destinoCols.filter((columna) => prodSet.has(columna));
}

async function instanceIds(project) {
  if (!(await tableExists(project, "auth", "instances"))) {
    return [];
  }
  const rows = await queryProject(
    project,
    "select id::text as id from auth.instances order by id",
    "listar auth.instances",
  );
  return rows.map((row) => String(row.id)).filter(Boolean);
}

async function copiarAuth() {
  escribir("Paso 2: copiando auth.users y auth.identities");
  const [colsProd, colsDestino, pkProd, pkDestino, instanciasProd, instanciasDestino] = await Promise.all([
    columnsByTable(prod, "auth"),
    columnsByTable(destino, "auth"),
    primaryKeysByTable(prod, "auth"),
    primaryKeysByTable(destino, "auth"),
    instanceIds(prod),
    instanceIds(destino),
  ]);
  const instanciaDestino = instanciasDestino.length === 1 ? instanciasDestino[0] : null;
  if (instanciaDestino && instanciasProd.some((id) => id !== instanciaDestino)) {
    escribir("  · auth.users.instance_id se remapeará a la instancia única del proyecto destino");
  }
  for (const tabla of ["users", "identities"]) {
    if (!colsProd.has(tabla) || !colsDestino.has(tabla)) {
      escribir(`  · auth.${tabla}: no existe en ambos proyectos, omitida`);
      continue;
    }
    const columnas = interseccionColumnas(colsProd.get(tabla) ?? [], colsDestino.get(tabla) ?? []);
    const transformar =
      tabla === "users" && instanciaDestino
        ? (row) => (row.instance_id ? { ...row, instance_id: instanciaDestino } : row)
        : null;
    await copiarTabla({
      columnas,
      conflicto: conflictoAuth(tabla, pkDestino.get(tabla) ?? []),
      esquema: "auth",
      orden: pkProd.get(tabla) ?? [],
      tabla,
      transformar,
    });
  }
}

async function copiarPublic(estado) {
  escribir("Paso 3: copiando tablas public");
  const pkProd = await primaryKeysByTable(prod, "public");
  for (const tabla of estado.tablasProd) {
    const columnas = interseccionColumnas(
      estado.columnasProd.get(tabla) ?? [],
      estado.columnasDestino.get(tabla) ?? [],
    );
    await copiarTabla({
      columnas,
      conflicto: args.soloDatos ? "ON CONFLICT DO NOTHING" : "",
      esquema: "public",
      orden: pkProd.get(tabla) ?? [],
      tabla,
    });
  }
}

async function sincronizarSecuencias() {
  const rows = await queryProject(
    destino,
    `select table_name, column_name,
       pg_get_serial_sequence(format('%I.%I', table_schema, table_name), column_name) as sequence_name
     from information_schema.columns
     where table_schema = 'public'
       and pg_get_serial_sequence(format('%I.%I', table_schema, table_name), column_name) is not null
     order by table_name, column_name`,
    "listar secuencias public destino",
  );
  let sincronizadas = 0;
  for (const row of rows) {
    const tabla = String(row.table_name);
    const columna = String(row.column_name);
    const secuencia = String(row.sequence_name);
    const maxRows = await queryProject(
      destino,
      `select max(${qi(columna)}) as maximo from ${qname("public", tabla)}`,
      `leer máximo ${tabla}.${columna}`,
    );
    const maximo = maxRows[0]?.maximo;
    if (maximo === null || maximo === undefined) {
      await ejecutarDestino(`select setval(${sqlLiteral(secuencia)}, 1, false);`, `reiniciar secuencia ${secuencia}`);
    } else if (/^-?\d+$/.test(String(maximo))) {
      const valor = BigInt(String(maximo));
      const sql =
        valor > 0n
          ? `select setval(${sqlLiteral(secuencia)}, ${valor.toString()}, true);`
          : `select setval(${sqlLiteral(secuencia)}, 1, false);`;
      await ejecutarDestino(sql, `sincronizar secuencia ${secuencia}`);
    } else {
      fallar(`secuencia ${secuencia}: MAX(${tabla}.${columna}) no es entero; no se sincroniza`);
    }
    sincronizadas += 1;
  }
  escribir(`Paso 3: ${sincronizadas} secuencias public sincronizadas`);
}

async function aplicarCandados() {
  await ejecutarDestino(
    `do $$
     begin
       if exists (
         select 1
         from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = '_reconstruir_saldos_precalculados'
       ) then
         perform public._reconstruir_saldos_precalculados();
       end if;
     end $$;`,
    "reconstruir saldos precalculados en destino",
  );
  escribir("Paso 4: saldos precalculados reconstruidos (si la función existe)");

  if (await tableExists(destino, "public", "ecf_config")) {
    await ejecutarDestino("update public.ecf_config set activo = false;", "apagar ecf_config en destino");
    escribir("Paso 4: ecf_config.activo = false aplicado en destino");
  } else {
    escribir("Paso 4: public.ecf_config no existe en destino; candado e-CF omitido");
  }
  if (await columnExists(destino, "public", "empresa", "logo_url")) {
    const prodUrl = `https://${PROD_REF}.supabase.co`;
    const testUrl = `https://${TEST_REF}.supabase.co`;
    await ejecutarDestino(
      `update public.empresa
       set logo_url = replace(logo_url, ${sqlLiteral(prodUrl)}, ${sqlLiteral(testUrl)})
       where logo_url like ${sqlLiteral(`${prodUrl}/%`)};`,
      "reescribir logo_url al proyecto de pruebas",
    );
    escribir("Paso 4: URLs absolutas de empresa.logo_url reescritas al proyecto de pruebas");
  }
}

function leerCredencialesStorageAuth() {
  const envAuth = existsSync(authEnvFile) ? parseEnvFile(authEnvFile) : {};
  const email = valorObligatorio(
    process.env.STORAGE_ADMIN_USER ??
      process.env.ZZTEST_ADMIN_USER ??
      process.env.ZZTEST_USER ??
      primerValor(envAuth, ["STORAGE_ADMIN_USER", "ZZTEST_ADMIN_USER", "ZZTEST_USER"]),
    `falta usuario para Storage (STORAGE_ADMIN_USER/ZZTEST_USER en entorno o ${authEnvFile}); o usa --sin-storage`,
  );
  const password = valorObligatorio(
    process.env.STORAGE_ADMIN_PASS ??
      process.env.ZZTEST_ADMIN_PASS ??
      process.env.ZZTEST_PASS ??
      primerValor(envAuth, ["STORAGE_ADMIN_PASS", "ZZTEST_ADMIN_PASS", "ZZTEST_PASS"]),
    `falta clave para Storage (STORAGE_ADMIN_PASS/ZZTEST_PASS en entorno o ${authEnvFile}); o usa --sin-storage`,
  );
  registrarSecreto(password);
  return { email, password };
}

async function obtenerRolUsuarioStorage(project, email) {
  const rows = await queryProject(
    project,
    `select p.rol
     from auth.users u
     join public.perfiles p on p.id = u.id
     where lower(u.email) = lower(${sqlLiteral(email)})
     limit 1`,
    "verificar rol de usuario para Storage",
  );
  return rows[0]?.rol ? String(rows[0].rol) : null;
}

function validarRolParaBuckets(rol, bucketsPendientes) {
  for (const bucket of bucketsPendientes) {
    if (bucket === "logos" && rol !== "admin") {
      fallar(
        `preflight Storage: el usuario tiene rol '${rol ?? "ninguno"}', pero subir al bucket 'logos' exige rol 'admin' (define STORAGE_ADMIN_USER/STORAGE_ADMIN_PASS o usa --sin-storage)`,
      );
    }
    if ((bucket === "productos" || bucket === "documentos") && rol !== "admin" && rol !== "contador") {
      fallar(
        `preflight Storage: el usuario tiene rol '${rol ?? "ninguno"}', pero subir al bucket '${bucket}' exige rol 'admin' o 'contador'`,
      );
    }
    if (bucket !== "logos" && bucket !== "productos" && bucket !== "documentos" && rol !== "admin") {
      fallar(
        `preflight Storage: el usuario tiene rol '${rol ?? "ninguno"}', pero subir al bucket '${bucket}' exige rol 'admin'`,
      );
    }
  }
}

async function obtenerSesionStorage(project, credenciales) {
  const anonKey = valorObligatorio(
    project.anonKey,
    `falta llave pública anon (${project.readOnly ? "SUPABASE_PROD_ANON_KEY en /root/.supabase.env" : "SUPABASE_PRUEBAS_ANON_KEY en /root/.supabase-pruebas.env"}) para sincronizar Storage`,
  );
  let respuesta;
  try {
    respuesta = await fetch(`https://${project.ref}.supabase.co/auth/v1/token?grant_type=password`, {
      body: JSON.stringify({ email: credenciales.email, password: credenciales.password }),
      headers: {
        apikey: anonKey,
        "content-type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    fallar(`Auth Storage en ${project.ref}: ${sanitizar(error instanceof Error ? error.message : error)}`);
  }
  const texto = await respuesta.text();
  let data = null;
  try {
    data = JSON.parse(texto);
  } catch {
    data = null;
  }
  if (!respuesta.ok || !data?.access_token) {
    fallar(`Auth Storage en ${project.ref}: HTTP ${respuesta.status} ${sanitizar(texto)}`);
  }
  registrarSecreto(data.access_token);
  return { accessToken: data.access_token, anonKey };
}

function encodeStoragePath(nombre) {
  return String(nombre)
    .split("/")
    .map((parte) => encodeURIComponent(parte))
    .join("/");
}

async function storageFetch({ ref, sesion, method, ruta, body, headers = {}, permitir404 = false }) {
  let respuesta;
  try {
    respuesta = await fetch(`https://${ref}.supabase.co/storage/v1${ruta}`, {
      body,
      headers: {
        apikey: sesion.anonKey,
        authorization: `Bearer ${sesion.accessToken}`,
        ...headers,
      },
      method,
      signal: AbortSignal.timeout(120000),
    });
  } catch (error) {
    fallar(`Storage ${method} ${ruta} en ${ref}: ${sanitizar(error instanceof Error ? error.message : error)}`);
  }
  if (!respuesta.ok && !(permitir404 && respuesta.status === 404)) {
    const texto = await respuesta.text();
    fallar(`Storage ${method} ${ruta} en ${ref}: HTTP ${respuesta.status} ${sanitizar(texto)}`);
  }
  return respuesta;
}

async function listarBuckets(project) {
  if (!(await tableExists(project, "storage", "buckets"))) {
    return [];
  }
  return queryProject(project, "select * from storage.buckets order by id", "listar storage.buckets");
}

function fileSizeLimit(valor) {
  if (typeof valor === "number") {
    return valor;
  }
  if (typeof valor === "string" && /^\d+$/.test(valor)) {
    return Number(valor);
  }
  return valor ?? null;
}

async function asegurarBuckets(prodBuckets) {
  const testBuckets = await listarBuckets(destino);
  const existentes = new Set(testBuckets.map((bucket) => String(bucket.id)));
  let creados = 0;
  let actualizados = 0;
  for (const bucket of prodBuckets) {
    const id = String(bucket.id ?? "");
    if (!id) {
      continue;
    }
    const name = String(bucket.name ?? id);
    const limit = fileSizeLimit(bucket.file_size_limit);
    const limitSql = typeof limit === "number" ? String(limit) : "null";
    const mimes = arrayTexto(bucket.allowed_mime_types);
    const mimesSql =
      mimes && mimes.length > 0 ? `array[${mimes.map((mime) => sqlLiteral(mime)).join(", ")}]::text[]` : "null";
    await ejecutarDestino(
      `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
       values (${sqlLiteral(id)}, ${sqlLiteral(name)}, ${Boolean(bucket.public)}, ${limitSql}, ${mimesSql})
       on conflict (id) do update set
         public = excluded.public,
         file_size_limit = excluded.file_size_limit,
         allowed_mime_types = excluded.allowed_mime_types;`,
      `asegurar bucket ${id}`,
    );
    if (existentes.has(id)) {
      actualizados += 1;
    } else {
      creados += 1;
    }
  }
  escribir(
    `Paso 5: buckets verificados (${prodBuckets.length} en producción, ${creados} creados y ${actualizados} actualizados en destino)`,
  );
}

async function listarObjetosStorage(project) {
  if (!(await tableExists(project, "storage", "objects"))) {
    return [];
  }
  const objetos = [];
  let offset = 0;
  const limite = 1000;
  let rows = [];
  do {
    rows = await queryProject(
      project,
      `select bucket_id, name, metadata
       from storage.objects
       where name is not null and name <> ''
       order by bucket_id, name
       offset ${offset}
       limit ${limite}`,
      `listar storage.objects offset ${offset}`,
    );
    objetos.push(...rows);
    offset += rows.length;
  } while (rows.length === limite);
  return objetos;
}

function claveObjeto(objeto) {
  return `${objeto.bucket_id}/${objeto.name}`;
}

function metadataObjeto(metadata, campo) {
  if (metadata && typeof metadata === "object" && typeof metadata[campo] === "string") {
    return metadata[campo];
  }
  return null;
}

async function copiarObjetoStorage({ objeto, prodSesion, testSesion, upsert }) {
  const bucket = encodeURIComponent(String(objeto.bucket_id));
  const nombre = encodeStoragePath(objeto.name);
  const descarga = await storageFetch({
    method: "GET",
    ref: PROD_REF,
    ruta: `/object/authenticated/${bucket}/${nombre}`,
    sesion: prodSesion,
  });
  const bytes = Buffer.from(await descarga.arrayBuffer());
  const contentType =
    metadataObjeto(objeto.metadata, "mimetype") ?? descarga.headers.get("content-type") ?? "application/octet-stream";
  const cacheControl = metadataObjeto(objeto.metadata, "cacheControl") ?? descarga.headers.get("cache-control");
  const headers = {
    "content-type": contentType,
  };
  if (upsert) {
    headers["x-upsert"] = "true";
  }
  if (cacheControl) {
    headers["cache-control"] = cacheControl;
  }
  await storageFetch({
    body: bytes,
    headers,
    method: "POST",
    ref: TEST_REF,
    ruta: `/object/${bucket}/${nombre}`,
    sesion: testSesion,
  });
}

function esperar(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function copiarObjetoConReintentos(opciones) {
  let ultimoError = null;
  for (let intento = 1; intento <= 2; intento += 1) {
    try {
      await copiarObjetoStorage(opciones);
      return;
    } catch (error) {
      ultimoError = error;
      if (intento < 2) {
        await esperar(500 * intento);
      }
    }
  }
  throw ultimoError instanceof Error ? ultimoError : new Error(String(ultimoError));
}

async function mapLimit(items, limite, worker) {
  const errores = [];
  let indice = 0;
  let completados = 0;
  const total = items.length;
  const runners = Array.from({ length: Math.min(limite, total) }, async () => {
    while (indice < total) {
      const actual = indice;
      indice += 1;
      try {
        await worker(items[actual], actual);
      } catch (error) {
        errores.push({ item: items[actual], message: error instanceof Error ? error.message : String(error) });
      } finally {
        completados += 1;
        if (completados % 25 === 0 || completados === total) {
          escribir(`  · storage: ${completados}/${total} objetos procesados`);
        }
      }
    }
  });
  await Promise.all(runners);
  return errores;
}

async function preflightStorage() {
  const [prodBuckets, objetosProd, objetosDestino] = await Promise.all([
    listarBuckets(prod),
    listarObjetosStorage(prod),
    listarObjetosStorage(destino),
  ]);
  const clavesDestino = new Set(objetosDestino.map(claveObjeto));
  const pendientes = objetosProd.filter((objeto) => !clavesDestino.has(claveObjeto(objeto)));
  const omitidos = objetosProd.length - pendientes.length;
  if (pendientes.length === 0) {
    escribir(`Preflight Storage: sin objetos pendientes (${omitidos} ya presentes en destino)`);
    return { credenciales: null, omitidos, pendientes, prodBuckets, prodSesion: null };
  }

  valorObligatorio(
    prod.anonKey,
    `preflight Storage: falta SUPABASE_PROD_ANON_KEY en ${prodEnvFile} (llave pública leída desde archivo env)`,
  );
  valorObligatorio(
    destino.anonKey,
    `preflight Storage: falta SUPABASE_PRUEBAS_ANON_KEY en ${testEnvFile} (llave pública leída desde archivo env)`,
  );
  const credenciales = leerCredencialesStorageAuth();
  const bucketsPendientes = new Set(pendientes.map((objeto) => String(objeto.bucket_id)));
  const rol = await obtenerRolUsuarioStorage(prod, credenciales.email);
  validarRolParaBuckets(rol, bucketsPendientes);
  const prodSesion = await obtenerSesionStorage(prod, credenciales);
  escribir(
    `Preflight Storage OK: ${pendientes.length} pendientes (${[...bucketsPendientes].join(", ")}), rol '${rol}' autorizado`,
  );
  return { credenciales, omitidos, pendientes, prodBuckets, prodSesion };
}

async function sincronizarStorage(planStorage) {
  await asegurarBuckets(planStorage.prodBuckets);
  if (planStorage.pendientes.length === 0) {
    escribir(`Paso 5: storage al día (${planStorage.omitidos} objetos ya presentes en destino)`);
    return;
  }

  const testSesion = await obtenerSesionStorage(destino, planStorage.credenciales);

  escribir(
    `Paso 5: copiando ${planStorage.pendientes.length} objetos de storage vía RLS (${planStorage.omitidos} ya existentes omitidos)`,
  );
  const errores = await mapLimit(planStorage.pendientes, CONCURRENCIA_STORAGE, async (objeto) => {
    await copiarObjetoConReintentos({
      objeto,
      prodSesion: planStorage.prodSesion,
      testSesion,
      upsert: objeto.bucket_id === "logos",
    });
  });
  if (errores.length > 0) {
    const ejemplo = errores[0];
    fallar(
      `fallaron ${errores.length} objetos de storage (${ejemplo.item?.bucket_id}/${ejemplo.item?.name}): ${sanitizar(ejemplo.message)}`,
    );
  }
  escribir(
    `Paso 5: storage sincronizado (${planStorage.pendientes.length} copiados, ${planStorage.omitidos} ya presentes)`,
  );
}

function formatearFila(columnas, anchos) {
  return columnas.map((columna, indice) => String(columna).padEnd(anchos[indice])).join("  ");
}

async function verificacionFinal() {
  escribir("Paso 6: verificación final de conteos");
  const objetos = [
    ["productos", "public", "productos"],
    ["contactos", "public", "contactos"],
    ["facturas", "public", "facturas"],
    ["asientos", "public", "asientos"],
    ["perfiles", "public", "perfiles"],
    ["auth.users", "auth", "users"],
  ];
  if (!args.sinStorage) {
    objetos.push(["storage.objects", "storage", "objects"]);
  }
  const lineas = [];
  const fallos = [];
  for (const [nombre, esquema, tabla] of objetos) {
    const existeProd = await tableExists(prod, esquema, tabla);
    const existeDestino = await tableExists(destino, esquema, tabla);
    if (!existeProd || !existeDestino) {
      lineas.push([nombre, "sin tabla", "sin tabla", "FALTA"]);
      fallos.push(`${nombre}: tabla ausente en origen o destino`);
      continue;
    }
    const [prodCount, destinoCount] = await Promise.all([
      countRows(prod, esquema, tabla),
      countRows(destino, esquema, tabla),
    ]);
    const coincide = esquema === "storage" ? destinoCount >= prodCount : prodCount === destinoCount;
    const estado = coincide ? "OK" : "MISMATCH";
    lineas.push([nombre, String(prodCount), String(destinoCount), estado]);
    if (!coincide) {
      fallos.push(`${nombre}: producción=${prodCount}, destino=${destinoCount}`);
    }
  }
  const anchos = [18, 12, 12, 8];
  escribir(formatearFila(["objeto", "producción", "destino", "estado"], anchos));
  escribir(formatearFila(["------", "----------", "-------", "------"], anchos));
  for (const linea of lineas) {
    escribir(formatearFila(linea, anchos));
  }
  if (args.sinStorage) {
    escribir("storage.objects: omitido por --sin-storage (not measured)");
  }
  if (fallos.length > 0) {
    fallar(`verificación final falló: ${fallos.join("; ")}`);
  }
}

async function main() {
  escribir("Clonado producción → pruebas iniciado");
  escribir(`Origen (solo lectura): ${PROD_REF}`);
  escribir(`Destino (escritura controlada): ${TEST_REF}`);
  escribir(`Canal de escritura destino: ${usarPsqlDestino ? "psql directo" : "Supabase Management API"}`);
  if (!testDbPassword) {
    escribir("Aviso: no hay contraseña DB de pruebas; las migraciones pendientes no se aplicarán automáticamente");
  }

  const estado = await prepararEsquema();
  const planStorage = args.sinStorage ? null : await preflightStorage();
  await limpiarDestino();
  await copiarAuth();
  await copiarPublic(estado);
  await sincronizarSecuencias();
  await aplicarCandados();
  if (planStorage) {
    await sincronizarStorage(planStorage);
  } else {
    escribir("Paso 5: omitido por --sin-storage");
  }
  await verificacionFinal();
  escribir("Clonado producción → pruebas terminado correctamente");
}

try {
  args = parseArgs(process.argv.slice(2));
  if (!args.confirm) {
    ayuda();
    process.exitCode = 1;
  } else {
    const prodEnv = parseEnvFile(prodEnvFile);
    const testEnv = parseEnvFile(testEnvFile);

    PROD_REF =
      process.env.PROD_REF ?? primerValor(prodEnv, ["SUPABASE_PROD_REF", "SUPABASE_PROJECT_REF"]) ?? PROD_REF_DEFECTO;
    TEST_REF =
      process.env.TEST_REF ??
      primerValor(testEnv, ["SUPABASE_PRUEBAS_REF", "SUPABASE_PROJECT_REF"]) ??
      TEST_REF_DEFECTO;

    if (!/^[a-z0-9]{10,32}$/.test(PROD_REF) || !/^[a-z0-9]{10,32}$/.test(TEST_REF)) {
      fallar("los project refs de origen o destino tienen formato inválido");
    }
    if (PROD_REF === NEXO_REF_PROHIBIDO || PROD_REF !== PROD_REF_DEFECTO) {
      fallar(
        `guarda de seguridad: origen no autorizado (${PROD_REF}); solo se permite leer desde producción OXYMAT (${PROD_REF_DEFECTO})`,
      );
    }
    if (
      TEST_REF === PROD_REF_DEFECTO ||
      TEST_REF === NEXO_REF_PROHIBIDO ||
      TEST_REF === PROD_REF ||
      TEST_REF !== TEST_REF_DEFECTO
    ) {
      fallar(
        `guarda de seguridad: destino prohibido (${TEST_REF}); solo se permite escribir en OXYMAT-PRUEBAS (${TEST_REF_DEFECTO})`,
      );
    }

    const prodToken = valorObligatorio(
      process.env.SUPABASE_PROD_ACCESS_TOKEN ?? primerValor(prodEnv, ["SUPABASE_ACCESS_TOKEN"]),
      `falta SUPABASE_ACCESS_TOKEN en ${prodEnvFile}`,
    );
    const testToken = valorObligatorio(
      process.env.SUPABASE_PRUEBAS_ACCESS_TOKEN ?? primerValor(testEnv, ["SUPABASE_ACCESS_TOKEN"]),
      `falta SUPABASE_ACCESS_TOKEN en ${testEnvFile}`,
    );
    testDbPassword = primerValor(testEnv, [
      "SUPABASE_PRUEBAS_DB_PASSWORD",
      "SUPABASE_DB_PASSWORD",
      "POSTGRES_PASSWORD",
    ]);

    const prodAnonKey =
      process.env.SUPABASE_PROD_ANON_KEY ??
      primerValor(prodEnv, ["SUPABASE_PROD_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);
    const testAnonKey =
      process.env.SUPABASE_PRUEBAS_ANON_KEY ??
      primerValor(testEnv, ["SUPABASE_PRUEBAS_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]);

    registrarSecreto(prodToken);
    registrarSecreto(testToken);
    registrarSecreto(testDbPassword);

    prod = { anonKey: prodAnonKey, readOnly: true, ref: PROD_REF, token: prodToken };
    destino = { anonKey: testAnonKey, readOnly: false, ref: TEST_REF, token: testToken };
    psqlDisponible = comandoDisponible("psql");
    usarPsqlDestino = Boolean(testDbPassword) && psqlDisponible;
    conninfoDestino = `host=db.${TEST_REF}.supabase.co port=5432 dbname=postgres user=postgres sslmode=require`;

    await main();
  }
} catch (error) {
  escribirError(`ERROR: ${sanitizar(error instanceof Error ? error.message : error)}`);
  process.exitCode = 1;
}
