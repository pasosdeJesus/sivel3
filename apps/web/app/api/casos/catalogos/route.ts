import { NextRequest, NextResponse } from 'next/server'

import { newKyselyPostgresql } from '@/.config/kysely.config'
import { cargarCatalogosCaso } from '@/lib/casosEditor'
import { leerSesion } from '@/lib/sesion'

/** `GET /api/casos/catalogos` — catálogos del editor (requiere sesión de sitio). */
export async function GET(req: NextRequest) {
  const sesion = leerSesion(req)
  if (!sesion) {
    return NextResponse.json(
      { error: 'Conecta tu billetera e inicia sesión', code: 'sin_sesion' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  try {
    const catalogos = await cargarCatalogosCaso(newKyselyPostgresql())
    return NextResponse.json(catalogos, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('GET /api/casos/catalogos error:', error)
    return NextResponse.json(
      { error: 'Error interno al cargar catálogos', code: 'error_interno' },
      { status: 500 },
    )
  }
}
