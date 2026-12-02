export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      activo_depreciaciones: {
        Row: {
          activo_id: string
          asiento_id: string
          creado_en: string
          creado_por: string | null
          id: string
          monto: number
          periodo: string
        }
        ComputedFields: never
        Insert: {
          activo_id: string
          asiento_id: string
          creado_en?: string
          creado_por?: string | null
          id?: string
          monto: number
          periodo: string
        }
        Update: {
          activo_id?: string
          asiento_id?: string
          creado_en?: string
          creado_por?: string | null
          id?: string
          monto?: number
          periodo?: string
        }
        Relationships: [
          {
            foreignKeyName: "activo_depreciaciones_activo_id_fkey"
            columns: ["activo_id"]
            isOneToOne: false
            referencedRelation: "activos_fijos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activo_depreciaciones_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
        ]
      }
      activos_fijos: {
        Row: {
          asiento_id: string | null
          cantidad: number
          costo_unitario: number
          creado_en: string
          creado_por: string | null
          cuenta_activo_id: string
          cuenta_depreciacion_id: string
          cuenta_gasto_id: string
          fecha_adquisicion: string
          fecha_inicio_depreciacion: string
          id: string
          monto_total: number
          nombre: string
          proveedor_contacto_id: string | null
          referencia: string | null
          tipo_activo: string
          valor_residual: number
          vida_util_meses: number
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          cantidad?: number
          costo_unitario: number
          creado_en?: string
          creado_por?: string | null
          cuenta_activo_id: string
          cuenta_depreciacion_id: string
          cuenta_gasto_id: string
          fecha_adquisicion?: string
          fecha_inicio_depreciacion?: string
          id?: string
          monto_total: number
          nombre: string
          proveedor_contacto_id?: string | null
          referencia?: string | null
          tipo_activo?: string
          valor_residual?: number
          vida_util_meses: number
        }
        Update: {
          asiento_id?: string | null
          cantidad?: number
          costo_unitario?: number
          creado_en?: string
          creado_por?: string | null
          cuenta_activo_id?: string
          cuenta_depreciacion_id?: string
          cuenta_gasto_id?: string
          fecha_adquisicion?: string
          fecha_inicio_depreciacion?: string
          id?: string
          monto_total?: number
          nombre?: string
          proveedor_contacto_id?: string | null
          referencia?: string | null
          tipo_activo?: string
          valor_residual?: number
          vida_util_meses?: number
        }
        Relationships: [
          {
            foreignKeyName: "activos_fijos_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activos_fijos_cuenta_activo_id_fkey"
            columns: ["cuenta_activo_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activos_fijos_cuenta_depreciacion_id_fkey"
            columns: ["cuenta_depreciacion_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activos_fijos_cuenta_gasto_id_fkey"
            columns: ["cuenta_gasto_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activos_fijos_proveedor_contacto_id_fkey"
            columns: ["proveedor_contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
        ]
      }
      adjuntos: {
        Row: {
          bytes: number
          creado_en: string
          creado_por: string | null
          creado_por_nombre: string | null
          entidad_id: string
          entidad_tipo: string
          id: string
          mime: string
          nombre: string
          path: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          entidad_id: string
          entidad_tipo: string
          id?: string
          mime: string
          nombre: string
          path: string
        }
        Update: {
          bytes?: number
          creado_en?: string
          creado_por?: string | null
          creado_por_nombre?: string | null
          entidad_id?: string
          entidad_tipo?: string
          id?: string
          mime?: string
          nombre?: string
          path?: string
        }
        Relationships: []
      }
      ajuste_inventario_lineas: {
        Row: {
          ajuste_id: string
          cantidad: number
          costo_unitario: number
          id: string
          producto_id: string
          tipo: string
          total: number
        }
        ComputedFields: never
        Insert: {
          ajuste_id: string
          cantidad: number
          costo_unitario?: number
          id?: string
          producto_id: string
          tipo: string
          total?: number
        }
        Update: {
          ajuste_id?: string
          cantidad?: number
          costo_unitario?: number
          id?: string
          producto_id?: string
          tipo?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ajuste_inventario_lineas_ajuste_id_fkey"
            columns: ["ajuste_id"]
            isOneToOne: false
            referencedRelation: "ajustes_inventario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ajuste_inventario_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      ajustes_inventario: {
        Row: {
          almacen_id: string
          asiento_id: string | null
          creado_en: string
          creado_por: string | null
          estado: string
          fecha: string
          id: string
          numero: number
          observaciones: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          almacen_id: string
          asiento_id?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha?: string
          id?: string
          numero?: number
          observaciones?: string | null
          total?: number
        }
        Update: {
          almacen_id?: string
          asiento_id?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha?: string
          id?: string
          numero?: number
          observaciones?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ajustes_inventario_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ajustes_inventario_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
        ]
      }
      almacenes: {
        Row: {
          activo: boolean
          creado_en: string
          es_principal: boolean
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          es_principal?: boolean
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          creado_en?: string
          es_principal?: boolean
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      asiento_lineas: {
        Row: {
          asiento_id: string
          centro_costo_id: string | null
          contacto_id: string | null
          credito: number
          cuenta_id: string
          debito: number
          descripcion: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          asiento_id: string
          centro_costo_id?: string | null
          contacto_id?: string | null
          credito?: number
          cuenta_id: string
          debito?: number
          descripcion?: string | null
          id?: string
        }
        Update: {
          asiento_id?: string
          centro_costo_id?: string | null
          contacto_id?: string | null
          credito?: number
          cuenta_id?: string
          debito?: number
          descripcion?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asiento_lineas_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asiento_lineas_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asiento_lineas_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asiento_lineas_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      asientos: {
        Row: {
          anula_asiento_id: string | null
          codigo: string | null
          creado_en: string
          creado_por: string | null
          descripcion: string
          fecha: string
          id: string
          numeracion_egreso: string | null
          numeracion_ingreso: string | null
          numero: number
          origen_id: string | null
          origen_tipo: string
          producto_id: string | null
          tipo_entrada_id: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          anula_asiento_id?: string | null
          codigo?: string | null
          creado_en?: string
          creado_por?: string | null
          descripcion: string
          fecha?: string
          id?: string
          numeracion_egreso?: string | null
          numeracion_ingreso?: string | null
          numero?: number
          origen_id?: string | null
          origen_tipo: string
          producto_id?: string | null
          tipo_entrada_id?: string | null
          total?: number
        }
        Update: {
          anula_asiento_id?: string | null
          codigo?: string | null
          creado_en?: string
          creado_por?: string | null
          descripcion?: string
          fecha?: string
          id?: string
          numeracion_egreso?: string | null
          numeracion_ingreso?: string | null
          numero?: number
          origen_id?: string | null
          origen_tipo?: string
          producto_id?: string | null
          tipo_entrada_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "asientos_anula_asiento_id_fkey"
            columns: ["anula_asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asientos_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asientos_tipo_entrada_id_fkey"
            columns: ["tipo_entrada_id"]
            isOneToOne: false
            referencedRelation: "tipos_entrada_diario"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria: {
        Row: {
          accion: string
          cambios: NonNullable<Json>
          creado_en: string
          entidad: string
          entidad_etiqueta: string
          entidad_id: string | null
          id: string
          usuario_id: string | null
          usuario_nombre: string
        }
        ComputedFields: never
        Insert: {
          accion: string
          cambios?: NonNullable<Json>
          creado_en?: string
          entidad: string
          entidad_etiqueta?: string
          entidad_id?: string | null
          id?: string
          usuario_id?: string | null
          usuario_nombre?: string
        }
        Update: {
          accion?: string
          cambios?: NonNullable<Json>
          creado_en?: string
          entidad?: string
          entidad_etiqueta?: string
          entidad_id?: string | null
          id?: string
          usuario_id?: string | null
          usuario_nombre?: string
        }
        Relationships: []
      }
      categorias_productos: {
        Row: {
          activo: boolean
          creado_en: string
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          creado_en?: string
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      centros_costo: {
        Row: {
          activo: boolean
          codigo: string
          creado_en: string
          descripcion: string | null
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          creado_en?: string
          descripcion?: string | null
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          creado_en?: string
          descripcion?: string | null
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      cierres_resultados: {
        Row: {
          anio: number
          asiento_id: string
          creado_en: string
          creado_por: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          anio: number
          asiento_id: string
          creado_en?: string
          creado_por?: string | null
          total?: number
        }
        Update: {
          anio?: number
          asiento_id?: string
          creado_en?: string
          creado_por?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "cierres_resultados_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
        ]
      }
      combo_componentes: {
        Row: {
          cantidad: number
          combo_id: string
          componente_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          combo_id: string
          componente_id: string
          id?: string
        }
        Update: {
          cantidad?: number
          combo_id?: string
          componente_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "combo_componentes_combo_id_fkey"
            columns: ["combo_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combo_componentes_componente_id_fkey"
            columns: ["componente_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      conciliacion_movimientos: {
        Row: {
          asiento_linea_id: string
          conciliacion_id: string
        }
        ComputedFields: never
        Insert: {
          asiento_linea_id: string
          conciliacion_id: string
        }
        Update: {
          asiento_linea_id?: string
          conciliacion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conciliacion_movimientos_asiento_linea_id_fkey"
            columns: ["asiento_linea_id"]
            isOneToOne: true
            referencedRelation: "asiento_lineas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliacion_movimientos_conciliacion_id_fkey"
            columns: ["conciliacion_id"]
            isOneToOne: false
            referencedRelation: "conciliaciones"
            referencedColumns: ["id"]
          },
        ]
      }
      conciliaciones: {
        Row: {
          asiento_id: string | null
          conciliado_en: string | null
          creado_en: string
          creado_por: string | null
          cuenta_entradas_id: string | null
          cuenta_gastos_id: string | null
          cuenta_id: string
          cuenta_impuestos_id: string | null
          entradas_bancarias: number
          estado: string
          fecha_desde: string
          fecha_hasta: string
          gastos_bancarios: number
          id: string
          impuestos_bancarios: number
          saldo_bancario: number | null
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          conciliado_en?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_entradas_id?: string | null
          cuenta_gastos_id?: string | null
          cuenta_id: string
          cuenta_impuestos_id?: string | null
          entradas_bancarias?: number
          estado?: string
          fecha_desde: string
          fecha_hasta: string
          gastos_bancarios?: number
          id?: string
          impuestos_bancarios?: number
          saldo_bancario?: number | null
        }
        Update: {
          asiento_id?: string | null
          conciliado_en?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_entradas_id?: string | null
          cuenta_gastos_id?: string | null
          cuenta_id?: string
          cuenta_impuestos_id?: string | null
          entradas_bancarias?: number
          estado?: string
          fecha_desde?: string
          fecha_hasta?: string
          gastos_bancarios?: number
          id?: string
          impuestos_bancarios?: number
          saldo_bancario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "conciliaciones_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliaciones_cuenta_entradas_id_fkey"
            columns: ["cuenta_entradas_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliaciones_cuenta_gastos_id_fkey"
            columns: ["cuenta_gastos_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliaciones_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conciliaciones_cuenta_impuestos_id_fkey"
            columns: ["cuenta_impuestos_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      config_contable: {
        Row: {
          clave: string
          cuenta_id: string
        }
        ComputedFields: never
        Insert: {
          clave: string
          cuenta_id: string
        }
        Update: {
          clave?: string
          cuenta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "config_contable_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      contactos: {
        Row: {
          activo: boolean
          correo: string | null
          creado_en: string
          cuenta_cxc_id: string | null
          cuenta_cxp_id: string | null
          direccion: string | null
          id: string
          limite_credito: number | null
          lista_precio_id: string | null
          municipio_provincia: string | null
          nombre: string
          rnc_cedula: string | null
          telefono: string | null
          tipo: string
          tipo_identificacion: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          correo?: string | null
          creado_en?: string
          cuenta_cxc_id?: string | null
          cuenta_cxp_id?: string | null
          direccion?: string | null
          id?: string
          limite_credito?: number | null
          lista_precio_id?: string | null
          municipio_provincia?: string | null
          nombre: string
          rnc_cedula?: string | null
          telefono?: string | null
          tipo?: string
          tipo_identificacion?: string | null
        }
        Update: {
          activo?: boolean
          correo?: string | null
          creado_en?: string
          cuenta_cxc_id?: string | null
          cuenta_cxp_id?: string | null
          direccion?: string | null
          id?: string
          limite_credito?: number | null
          lista_precio_id?: string | null
          municipio_provincia?: string | null
          nombre?: string
          rnc_cedula?: string | null
          telefono?: string | null
          tipo?: string
          tipo_identificacion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contactos_cuenta_cxc_id_fkey"
            columns: ["cuenta_cxc_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contactos_cuenta_cxp_id_fkey"
            columns: ["cuenta_cxp_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contactos_lista_precio_id_fkey"
            columns: ["lista_precio_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
        ]
      }
      conteo_inventario_lineas: {
        Row: {
          cantidad_contada: number
          cantidad_sistema: number
          conteo_id: string
          diferencia: number
          id: string
          notas: string | null
          producto_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad_contada: number
          cantidad_sistema?: number
          conteo_id: string
          diferencia?: number
          id?: string
          notas?: string | null
          producto_id: string
        }
        Update: {
          cantidad_contada?: number
          cantidad_sistema?: number
          conteo_id?: string
          diferencia?: number
          id?: string
          notas?: string | null
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conteo_inventario_lineas_conteo_id_fkey"
            columns: ["conteo_id"]
            isOneToOne: false
            referencedRelation: "conteos_inventario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conteo_inventario_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      conteos_inventario: {
        Row: {
          ajuste_id: string | null
          almacen_id: string
          creado_en: string
          creado_por: string | null
          estado: string
          fecha: string
          id: string
          notas: string | null
          numero: number
        }
        ComputedFields: never
        Insert: {
          ajuste_id?: string | null
          almacen_id: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha?: string
          id?: string
          notas?: string | null
          numero?: number
        }
        Update: {
          ajuste_id?: string | null
          almacen_id?: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha?: string
          id?: string
          notas?: string | null
          numero?: number
        }
        Relationships: [
          {
            foreignKeyName: "conteos_inventario_ajuste_id_fkey"
            columns: ["ajuste_id"]
            isOneToOne: false
            referencedRelation: "ajustes_inventario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conteos_inventario_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
        ]
      }
      cotizacion_lineas: {
        Row: {
          cantidad: number
          cotizacion_id: string
          descripcion: string
          descuento_pct: number
          factor_base: number
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          orden: number
          precio: number
          producto_id: string | null
          subtotal: number
          total: number
          unidad_id: string | null
          unidad_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          cotizacion_id: string
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Update: {
          cantidad?: number
          cotizacion_id?: string
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotizacion_lineas_cotizacion_id_fkey"
            columns: ["cotizacion_id"]
            isOneToOne: false
            referencedRelation: "cotizaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizacion_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizacion_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizacion_lineas_unidad_id_fkey"
            columns: ["unidad_id"]
            isOneToOne: false
            referencedRelation: "producto_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      cotizaciones: {
        Row: {
          centro_costo_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          descuento: number
          estado: string
          factura_id: string | null
          fecha: string
          id: string
          itbis: number
          notas: string | null
          numero: number
          origen: string
          otros_impuestos: number
          propina: number
          remision_id: string | null
          subtotal: number
          terminos: string | null
          total: number
          turno_id: string | null
          vencimiento: string
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          centro_costo_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          origen?: string
          otros_impuestos?: number
          propina?: number
          remision_id?: string | null
          subtotal?: number
          terminos?: string | null
          total?: number
          turno_id?: string | null
          vencimiento: string
          vendedor_id?: string | null
        }
        Update: {
          centro_costo_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          origen?: string
          otros_impuestos?: number
          propina?: number
          remision_id?: string | null
          subtotal?: number
          terminos?: string | null
          total?: number
          turno_id?: string | null
          vencimiento?: string
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotizaciones_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizaciones_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizaciones_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizaciones_remision_id_fkey"
            columns: ["remision_id"]
            isOneToOne: false
            referencedRelation: "remisiones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizaciones_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotizaciones_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "vendedores"
            referencedColumns: ["id"]
          },
        ]
      }
      cuenta_saldos: {
        Row: {
          actualizado_en: string
          creditos: number
          cuenta_id: string
          debitos: number
          movimientos: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          creditos?: number
          cuenta_id: string
          debitos?: number
          movimientos?: number
        }
        Update: {
          actualizado_en?: string
          creditos?: number
          cuenta_id?: string
          debitos?: number
          movimientos?: number
        }
        Relationships: [
          {
            foreignKeyName: "cuenta_saldos_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: true
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      cuenta_saldos_mensuales: {
        Row: {
          actualizado_en: string
          creditos: number
          cuenta_id: string
          debitos: number
          es_transferencia: boolean
          mes: string
          movimientos: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          creditos?: number
          cuenta_id: string
          debitos?: number
          es_transferencia?: boolean
          mes: string
          movimientos?: number
        }
        Update: {
          actualizado_en?: string
          creditos?: number
          cuenta_id?: string
          debitos?: number
          es_transferencia?: boolean
          mes?: string
          movimientos?: number
        }
        Relationships: [
          {
            foreignKeyName: "cuenta_saldos_mensuales_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      cuentas: {
        Row: {
          acepta_movimientos: boolean
          activa: boolean
          categoria_dgii: string | null
          codigo: string
          descripcion: string | null
          es_caja_banco: boolean
          id: string
          naturaleza: string
          nombre: string
          numero_cuenta: string | null
          padre_id: string | null
          tipo: string
          tipo_banco: string | null
          tipo_compra: string | null
          tipo_ingreso: string | null
        }
        ComputedFields: never
        Insert: {
          acepta_movimientos?: boolean
          activa?: boolean
          categoria_dgii?: string | null
          codigo: string
          descripcion?: string | null
          es_caja_banco?: boolean
          id?: string
          naturaleza: string
          nombre: string
          numero_cuenta?: string | null
          padre_id?: string | null
          tipo: string
          tipo_banco?: string | null
          tipo_compra?: string | null
          tipo_ingreso?: string | null
        }
        Update: {
          acepta_movimientos?: boolean
          activa?: boolean
          categoria_dgii?: string | null
          codigo?: string
          descripcion?: string | null
          es_caja_banco?: boolean
          id?: string
          naturaleza?: string
          nombre?: string
          numero_cuenta?: string | null
          padre_id?: string | null
          tipo?: string
          tipo_banco?: string | null
          tipo_compra?: string | null
          tipo_ingreso?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cuentas_padre_id_fkey"
            columns: ["padre_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      ecf_config: {
        Row: {
          activo: boolean
          ambiente: string
          cert_cifrado: string | null
          cert_huella_sha256: string | null
          cert_numero_serie: string | null
          cert_pass_cifrada: string | null
          cert_titular: string | null
          cert_valido_hasta: string | null
          created_at: string
          dominio_base: string | null
          razon_social: string
          rnc: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          ambiente?: string
          cert_cifrado?: string | null
          cert_huella_sha256?: string | null
          cert_numero_serie?: string | null
          cert_pass_cifrada?: string | null
          cert_titular?: string | null
          cert_valido_hasta?: string | null
          created_at?: string
          dominio_base?: string | null
          razon_social: string
          rnc: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          activo?: boolean
          ambiente?: string
          cert_cifrado?: string | null
          cert_huella_sha256?: string | null
          cert_numero_serie?: string | null
          cert_pass_cifrada?: string | null
          cert_titular?: string | null
          cert_valido_hasta?: string | null
          created_at?: string
          dominio_base?: string | null
          razon_social?: string
          rnc?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      ecf_envios: {
        Row: {
          ambiente: string
          codigo_seguridad: string | null
          contingencia_offline: boolean
          created_at: string
          documento_id: string | null
          documento_tipo: string
          encf: string
          es_rfce: boolean
          estado: string
          fecha_hora_firma: string | null
          id: string
          intentos: number
          mensajes: string[] | null
          proximo_reintento_at: string | null
          respuesta_dgii: Json | null
          rnc_emisor: string
          secuencia_utilizada: boolean | null
          tipo_ecf: string
          track_id: string | null
          ultimo_intento_at: string | null
          updated_at: string
          url_qr: string | null
          xml_firmado: string | null
          xml_rfce: string | null
        }
        ComputedFields: never
        Insert: {
          ambiente?: string
          codigo_seguridad?: string | null
          contingencia_offline?: boolean
          created_at?: string
          documento_id?: string | null
          documento_tipo: string
          encf: string
          es_rfce?: boolean
          estado: string
          fecha_hora_firma?: string | null
          id?: string
          intentos?: number
          mensajes?: string[] | null
          proximo_reintento_at?: string | null
          respuesta_dgii?: Json | null
          rnc_emisor: string
          secuencia_utilizada?: boolean | null
          tipo_ecf: string
          track_id?: string | null
          ultimo_intento_at?: string | null
          updated_at?: string
          url_qr?: string | null
          xml_firmado?: string | null
          xml_rfce?: string | null
        }
        Update: {
          ambiente?: string
          codigo_seguridad?: string | null
          contingencia_offline?: boolean
          created_at?: string
          documento_id?: string | null
          documento_tipo?: string
          encf?: string
          es_rfce?: boolean
          estado?: string
          fecha_hora_firma?: string | null
          id?: string
          intentos?: number
          mensajes?: string[] | null
          proximo_reintento_at?: string | null
          respuesta_dgii?: Json | null
          rnc_emisor?: string
          secuencia_utilizada?: boolean | null
          tipo_ecf?: string
          track_id?: string | null
          ultimo_intento_at?: string | null
          updated_at?: string
          url_qr?: string | null
          xml_firmado?: string | null
          xml_rfce?: string | null
        }
        Relationships: []
      }
      ecf_recibidos: {
        Row: {
          codigo_motivo_no_recibido: string | null
          codigo_seguridad: string | null
          correo_emisor: string | null
          created_at: string
          encf: string
          estado_acecf: string
          estado_arecf: string
          factura_compra_id: string | null
          fecha_acecf: string | null
          fecha_emision: string | null
          firma_valida: boolean
          id: string
          items_resumen: NonNullable<Json>
          moneda: string
          monto_exento: number
          monto_gravado: number
          monto_total: number
          motivo_rechazo: string | null
          origen: string
          razon_social_emisor: string
          recibido_at: string
          rnc_emisor: string
          rnc_receptor: string
          tipo_ecf: string
          total_itbis: number
          updated_at: string
          xml_acecf: string | null
          xml_arecf: string | null
          xml_original: string
        }
        ComputedFields: never
        Insert: {
          codigo_motivo_no_recibido?: string | null
          codigo_seguridad?: string | null
          correo_emisor?: string | null
          created_at?: string
          encf: string
          estado_acecf?: string
          estado_arecf?: string
          factura_compra_id?: string | null
          fecha_acecf?: string | null
          fecha_emision?: string | null
          firma_valida?: boolean
          id?: string
          items_resumen?: NonNullable<Json>
          moneda?: string
          monto_exento?: number
          monto_gravado?: number
          monto_total?: number
          motivo_rechazo?: string | null
          origen?: string
          razon_social_emisor: string
          recibido_at?: string
          rnc_emisor: string
          rnc_receptor: string
          tipo_ecf: string
          total_itbis?: number
          updated_at?: string
          xml_acecf?: string | null
          xml_arecf?: string | null
          xml_original: string
        }
        Update: {
          codigo_motivo_no_recibido?: string | null
          codigo_seguridad?: string | null
          correo_emisor?: string | null
          created_at?: string
          encf?: string
          estado_acecf?: string
          estado_arecf?: string
          factura_compra_id?: string | null
          fecha_acecf?: string | null
          fecha_emision?: string | null
          firma_valida?: boolean
          id?: string
          items_resumen?: NonNullable<Json>
          moneda?: string
          monto_exento?: number
          monto_gravado?: number
          monto_total?: number
          motivo_rechazo?: string | null
          origen?: string
          razon_social_emisor?: string
          recibido_at?: string
          rnc_emisor?: string
          rnc_receptor?: string
          tipo_ecf?: string
          total_itbis?: number
          updated_at?: string
          xml_acecf?: string | null
          xml_arecf?: string | null
          xml_original?: string
        }
        Relationships: [
          {
            foreignKeyName: "ecf_recibidos_factura_compra_id_fkey"
            columns: ["factura_compra_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      empleado_novedades_recurrentes: {
        Row: {
          activa: boolean
          concepto_id: string
          creado_en: string
          empleado_id: string
          fecha_fin: string | null
          fecha_inicio: string
          id: string
          monto: number | null
          notas: string | null
          porcentaje: number | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          concepto_id: string
          creado_en?: string
          empleado_id: string
          fecha_fin?: string | null
          fecha_inicio: string
          id?: string
          monto?: number | null
          notas?: string | null
          porcentaje?: number | null
        }
        Update: {
          activa?: boolean
          concepto_id?: string
          creado_en?: string
          empleado_id?: string
          fecha_fin?: string | null
          fecha_inicio?: string
          id?: string
          monto?: number | null
          notas?: string | null
          porcentaje?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "empleado_novedades_recurrentes_concepto_id_fkey"
            columns: ["concepto_id"]
            isOneToOne: false
            referencedRelation: "nomina_conceptos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "empleado_novedades_recurrentes_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
        ]
      }
      empleados: {
        Row: {
          area: string | null
          banco_nombre: string | null
          cargo: string | null
          centro_costo_id: string | null
          clave_tss: string | null
          contacto_id: string
          correo: string | null
          creado_en: string
          creado_por: string | null
          direccion: string | null
          estado: string
          fecha_fin: string | null
          fecha_ingreso: string
          frecuencia_pago: string
          id: string
          identificacion: string
          metodo_pago: string
          municipio: string | null
          numero_cuenta_banco: string | null
          primer_apellido: string
          primer_nombre: string
          salario_mensual: number
          segmento_contable: string
          segundo_apellido: string | null
          segundo_nombre: string | null
          telefono: string | null
          tipo_contrato: string
          tipo_cuenta_banco: string | null
          tipo_identificacion: string
          _nomina_contacto_empleado: string | null
          _nomina_validar_empleado: undefined | null
        }
        ComputedFields: "_nomina_contacto_empleado" | "_nomina_validar_empleado"
        Insert: {
          area?: string | null
          banco_nombre?: string | null
          cargo?: string | null
          centro_costo_id?: string | null
          clave_tss?: string | null
          contacto_id: string
          correo?: string | null
          creado_en?: string
          creado_por?: string | null
          direccion?: string | null
          estado?: string
          fecha_fin?: string | null
          fecha_ingreso: string
          frecuencia_pago: string
          id?: string
          identificacion: string
          metodo_pago?: string
          municipio?: string | null
          numero_cuenta_banco?: string | null
          primer_apellido: string
          primer_nombre: string
          salario_mensual: number
          segmento_contable?: string
          segundo_apellido?: string | null
          segundo_nombre?: string | null
          telefono?: string | null
          tipo_contrato?: string
          tipo_cuenta_banco?: string | null
          tipo_identificacion: string
        }
        Update: {
          area?: string | null
          banco_nombre?: string | null
          cargo?: string | null
          centro_costo_id?: string | null
          clave_tss?: string | null
          contacto_id?: string
          correo?: string | null
          creado_en?: string
          creado_por?: string | null
          direccion?: string | null
          estado?: string
          fecha_fin?: string | null
          fecha_ingreso?: string
          frecuencia_pago?: string
          id?: string
          identificacion?: string
          metodo_pago?: string
          municipio?: string | null
          numero_cuenta_banco?: string | null
          primer_apellido?: string
          primer_nombre?: string
          salario_mensual?: number
          segmento_contable?: string
          segundo_apellido?: string | null
          segundo_nombre?: string | null
          telefono?: string | null
          tipo_contrato?: string
          tipo_cuenta_banco?: string | null
          tipo_identificacion?: string
        }
        Relationships: [
          {
            foreignKeyName: "empleados_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "empleados_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: true
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
        ]
      }
      empresa: {
        Row: {
          correo: string | null
          direccion: string | null
          id: number
          logo_url: string | null
          nombre: string
          regimen: string | null
          rnc: string | null
          sucursal: string | null
          telefono: string | null
        }
        ComputedFields: never
        Insert: {
          correo?: string | null
          direccion?: string | null
          id?: number
          logo_url?: string | null
          nombre: string
          regimen?: string | null
          rnc?: string | null
          sucursal?: string | null
          telefono?: string | null
        }
        Update: {
          correo?: string | null
          direccion?: string | null
          id?: number
          logo_url?: string | null
          nombre?: string
          regimen?: string | null
          rnc?: string | null
          sucursal?: string | null
          telefono?: string | null
        }
        Relationships: []
      }
      existencias: {
        Row: {
          almacen_id: string
          cantidad: number
          cantidad_inicial: number
          maximo: number | null
          minimo: number
          producto_id: string
          ubicacion: string | null
        }
        ComputedFields: never
        Insert: {
          almacen_id: string
          cantidad?: number
          cantidad_inicial?: number
          maximo?: number | null
          minimo?: number
          producto_id: string
          ubicacion?: string | null
        }
        Update: {
          almacen_id?: string
          cantidad?: number
          cantidad_inicial?: number
          maximo?: number | null
          minimo?: number
          producto_id?: string
          ubicacion?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "existencias_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "existencias_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      factura_lineas: {
        Row: {
          cantidad: number
          costo_unitario: number
          descripcion: string
          descuento_pct: number
          factor_base: number
          factura_id: string
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          orden: number
          precio: number
          producto_id: string | null
          subtotal: number
          total: number
          unidad_id: string | null
          unidad_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo_unitario?: number
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          factura_id: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Update: {
          cantidad?: number
          costo_unitario?: number
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          factura_id?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "factura_lineas_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_lineas_unidad_id_fkey"
            columns: ["unidad_id"]
            isOneToOne: false
            referencedRelation: "producto_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      factura_recurrente_generaciones: {
        Row: {
          creado_en: string
          creado_por: string | null
          factura_id: string
          id: string
          periodo: string
          recurrente_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          creado_por?: string | null
          factura_id: string
          id?: string
          periodo: string
          recurrente_id: string
        }
        Update: {
          creado_en?: string
          creado_por?: string | null
          factura_id?: string
          id?: string
          periodo?: string
          recurrente_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factura_recurrente_generaciones_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_recurrente_generaciones_recurrente_id_fkey"
            columns: ["recurrente_id"]
            isOneToOne: false
            referencedRelation: "facturas_recurrentes"
            referencedColumns: ["id"]
          },
        ]
      }
      factura_recurrente_lineas: {
        Row: {
          cantidad: number
          descripcion: string
          descuento_pct: number
          id: string
          impuesto_id: string | null
          itbis_tasa: number
          precio: number
          producto_id: string | null
          recurrente_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis_tasa?: number
          precio?: number
          producto_id?: string | null
          recurrente_id: string
        }
        Update: {
          cantidad?: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis_tasa?: number
          precio?: number
          producto_id?: string | null
          recurrente_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factura_recurrente_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_recurrente_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factura_recurrente_lineas_recurrente_id_fkey"
            columns: ["recurrente_id"]
            isOneToOne: false
            referencedRelation: "facturas_recurrentes"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas: {
        Row: {
          almacen_id: string | null
          asiento_id: string | null
          cambio: number | null
          centro_costo_id: string | null
          client_uuid: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          credito: number
          descuento: number
          estado: string
          fecha: string
          fecha_anulacion: string | null
          id: string
          itbis: number
          monto_recibido: number | null
          motivo_anulacion_id: string | null
          ncf: string
          notas: string | null
          numero: number
          origen: string
          otros_impuestos: number
          pagado: number
          pie: string | null
          propina: number
          retenido: number
          subtotal: number
          terminos: string | null
          tipo_comprobante: string
          total: number
          turno_id: string | null
          vencimiento: string
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          asiento_id?: string | null
          cambio?: number | null
          centro_costo_id?: string | null
          client_uuid?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          credito?: number
          descuento?: number
          estado?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          monto_recibido?: number | null
          motivo_anulacion_id?: string | null
          ncf: string
          notas?: string | null
          numero?: number
          origen?: string
          otros_impuestos?: number
          pagado?: number
          pie?: string | null
          propina?: number
          retenido?: number
          subtotal?: number
          terminos?: string | null
          tipo_comprobante: string
          total?: number
          turno_id?: string | null
          vencimiento: string
          vendedor_id?: string | null
        }
        Update: {
          almacen_id?: string | null
          asiento_id?: string | null
          cambio?: number | null
          centro_costo_id?: string | null
          client_uuid?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          credito?: number
          descuento?: number
          estado?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          monto_recibido?: number | null
          motivo_anulacion_id?: string | null
          ncf?: string
          notas?: string | null
          numero?: number
          origen?: string
          otros_impuestos?: number
          pagado?: number
          pie?: string | null
          propina?: number
          retenido?: number
          subtotal?: number
          terminos?: string | null
          tipo_comprobante?: string
          total?: number
          turno_id?: string | null
          vencimiento?: string
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facturas_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_motivo_anulacion_id_fkey"
            columns: ["motivo_anulacion_id"]
            isOneToOne: false
            referencedRelation: "motivos_anulacion"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "vendedores"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas_proveedor: {
        Row: {
          almacen_id: string | null
          asiento_id: string | null
          centro_costo_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          credito: number
          estado: string
          fecha: string
          id: string
          itbis: number
          ncf: string | null
          notas: string | null
          numero: number
          otros_impuestos: number
          pagado: number
          propina: number
          retenido: number
          subtotal: number
          total: number
          vencimiento: string
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          asiento_id?: string | null
          centro_costo_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          credito?: number
          estado?: string
          fecha?: string
          id?: string
          itbis?: number
          ncf?: string | null
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          pagado?: number
          propina?: number
          retenido?: number
          subtotal?: number
          total?: number
          vencimiento: string
        }
        Update: {
          almacen_id?: string | null
          asiento_id?: string | null
          centro_costo_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          credito?: number
          estado?: string
          fecha?: string
          id?: string
          itbis?: number
          ncf?: string | null
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          pagado?: number
          propina?: number
          retenido?: number
          subtotal?: number
          total?: number
          vencimiento?: string
        }
        Relationships: [
          {
            foreignKeyName: "facturas_proveedor_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas_proveedor_lineas: {
        Row: {
          cantidad: number
          costo: number
          cuenta_id: string | null
          descripcion: string
          factor_base: number
          factura_proveedor_id: string
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          orden: number
          producto_id: string | null
          subtotal: number
          total: number
          unidad_id: string | null
          unidad_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          factor_base?: number
          factura_proveedor_id: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Update: {
          cantidad?: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          factor_base?: number
          factura_proveedor_id?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facturas_proveedor_lineas_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_lineas_factura_proveedor_id_fkey"
            columns: ["factura_proveedor_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facturas_proveedor_lineas_unidad_id_fkey"
            columns: ["unidad_id"]
            isOneToOne: false
            referencedRelation: "producto_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      facturas_recurrentes: {
        Row: {
          contacto_id: string
          creado_en: string
          creado_por: string | null
          fecha_inicio: string
          frecuencia_meses: number
          id: string
          notas: string | null
          numero: number
          pie: string | null
          plazo_dias: number
          terminos: string | null
          tipo_comprobante: string
          vigencia_hasta: string | null
        }
        ComputedFields: never
        Insert: {
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          fecha_inicio?: string
          frecuencia_meses?: number
          id?: string
          notas?: string | null
          numero?: number
          pie?: string | null
          plazo_dias?: number
          terminos?: string | null
          tipo_comprobante?: string
          vigencia_hasta?: string | null
        }
        Update: {
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          fecha_inicio?: string
          frecuencia_meses?: number
          id?: string
          notas?: string | null
          numero?: number
          pie?: string | null
          plazo_dias?: number
          terminos?: string | null
          tipo_comprobante?: string
          vigencia_hasta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facturas_recurrentes_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
        ]
      }
      gastos_menores: {
        Row: {
          asiento_id: string | null
          contacto_id: string | null
          creado_en: string
          creado_por: string | null
          cuenta_gasto_id: string
          cuenta_pago_id: string
          descripcion: string
          estado: string
          fecha: string
          fecha_anulacion: string | null
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          motivo_anulacion_id: string | null
          ncf: string | null
          numero: number
          otros_impuestos: number
          pago_recurrente_id: string | null
          periodo: string | null
          propina: number
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_gasto_id?: string
          cuenta_pago_id?: string
          descripcion: string
          estado?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          motivo_anulacion_id?: string | null
          ncf?: string | null
          numero?: number
          otros_impuestos?: number
          pago_recurrente_id?: string | null
          periodo?: string | null
          propina?: number
          subtotal?: number
          total?: number
        }
        Update: {
          asiento_id?: string | null
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_gasto_id?: string
          cuenta_pago_id?: string
          descripcion?: string
          estado?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          motivo_anulacion_id?: string | null
          ncf?: string | null
          numero?: number
          otros_impuestos?: number
          pago_recurrente_id?: string | null
          periodo?: string | null
          propina?: number
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "gastos_menores_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_cuenta_gasto_id_fkey"
            columns: ["cuenta_gasto_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_cuenta_pago_id_fkey"
            columns: ["cuenta_pago_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_motivo_anulacion_id_fkey"
            columns: ["motivo_anulacion_id"]
            isOneToOne: false
            referencedRelation: "motivos_anulacion"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gastos_menores_pago_recurrente_id_fkey"
            columns: ["pago_recurrente_id"]
            isOneToOne: false
            referencedRelation: "pagos_recurrentes"
            referencedColumns: ["id"]
          },
        ]
      }
      impuestos: {
        Row: {
          activo: boolean
          codigo: string
          creado_en: string
          cuenta_id: string | null
          id: string
          nombre: string
          orden: number
          tarifa: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          creado_en?: string
          cuenta_id?: string | null
          id?: string
          nombre: string
          orden?: number
          tarifa?: number
          tipo: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          creado_en?: string
          cuenta_id?: string | null
          id?: string
          nombre?: string
          orden?: number
          tarifa?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "impuestos_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      listas_precios: {
        Row: {
          activo: boolean
          creado_en: string
          es_principal: boolean
          id: string
          nombre: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          es_principal?: boolean
          id?: string
          nombre: string
          tipo?: string
        }
        Update: {
          activo?: boolean
          creado_en?: string
          es_principal?: boolean
          id?: string
          nombre?: string
          tipo?: string
        }
        Relationships: []
      }
      monedas: {
        Row: {
          activo: boolean
          codigo: string
          creado_en: string
          es_base: boolean
          nombre: string
          simbolo: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo: string
          creado_en?: string
          es_base?: boolean
          nombre: string
          simbolo: string
        }
        Update: {
          activo?: boolean
          codigo?: string
          creado_en?: string
          es_base?: boolean
          nombre?: string
          simbolo?: string
        }
        Relationships: []
      }
      motivos_anulacion: {
        Row: {
          activo: boolean
          codigo_dgii: string
          created_at: string
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          codigo_dgii: string
          created_at?: string
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          codigo_dgii?: string
          created_at?: string
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      movimientos_inventario: {
        Row: {
          almacen_id: string | null
          asiento_id: string | null
          cantidad: number
          cantidad_antes: number
          cantidad_despues: number
          costo_promedio_antes: number
          costo_promedio_despues: number
          costo_unitario: number
          creado_en: string
          creado_por: string | null
          descripcion: string | null
          documento_ref: string | null
          es_recosteo: boolean
          fecha: string
          id: string
          origen_id: string | null
          origen_tipo: string
          producto_id: string
          tipo: string
          valor_antes: number
          valor_despues: number
          valor_movimiento: number
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          asiento_id?: string | null
          cantidad?: number
          cantidad_antes: number
          cantidad_despues: number
          costo_promedio_antes?: number
          costo_promedio_despues?: number
          costo_unitario?: number
          creado_en?: string
          creado_por?: string | null
          descripcion?: string | null
          documento_ref?: string | null
          es_recosteo?: boolean
          fecha: string
          id?: string
          origen_id?: string | null
          origen_tipo: string
          producto_id: string
          tipo: string
          valor_antes?: number
          valor_despues?: number
          valor_movimiento?: number
        }
        Update: {
          almacen_id?: string | null
          asiento_id?: string | null
          cantidad?: number
          cantidad_antes?: number
          cantidad_despues?: number
          costo_promedio_antes?: number
          costo_promedio_despues?: number
          costo_unitario?: number
          creado_en?: string
          creado_por?: string | null
          descripcion?: string | null
          documento_ref?: string | null
          es_recosteo?: boolean
          fecha?: string
          id?: string
          origen_id?: string | null
          origen_tipo?: string
          producto_id?: string
          tipo?: string
          valor_antes?: number
          valor_despues?: number
          valor_movimiento?: number
        }
        Relationships: [
          {
            foreignKeyName: "movimientos_inventario_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_inventario_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimientos_inventario_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_conceptos: {
        Row: {
          activo: boolean
          clase: string
          codigo: string
          creado_en: string
          es_sistema: boolean
          grava_infotep: boolean
          grava_isr: boolean
          grava_tss: boolean
          id: string
          nombre: string
          orden: number
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          clase: string
          codigo: string
          creado_en?: string
          es_sistema?: boolean
          grava_infotep?: boolean
          grava_isr?: boolean
          grava_tss?: boolean
          id?: string
          nombre: string
          orden?: number
        }
        Update: {
          activo?: boolean
          clase?: string
          codigo?: string
          creado_en?: string
          es_sistema?: boolean
          grava_infotep?: boolean
          grava_isr?: boolean
          grava_tss?: boolean
          id?: string
          nombre?: string
          orden?: number
        }
        Relationships: []
      }
      nomina_config_empresa: {
        Row: {
          actualizado_en: string
          aplica_infotep: boolean
          categoria_empresa: string
          contacto_dgii_id: string | null
          contacto_infotep_id: string | null
          contacto_tss_id: string | null
          cuenta_pago_defecto_id: string | null
          cuenta_salarios_por_pagar_id: string | null
          frecuencia_defecto: string
          id: number
          registrar_provisiones: boolean
          riesgo_laboral: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          aplica_infotep?: boolean
          categoria_empresa?: string
          contacto_dgii_id?: string | null
          contacto_infotep_id?: string | null
          contacto_tss_id?: string | null
          cuenta_pago_defecto_id?: string | null
          cuenta_salarios_por_pagar_id?: string | null
          frecuencia_defecto?: string
          id?: number
          registrar_provisiones?: boolean
          riesgo_laboral?: string
        }
        Update: {
          actualizado_en?: string
          aplica_infotep?: boolean
          categoria_empresa?: string
          contacto_dgii_id?: string | null
          contacto_infotep_id?: string | null
          contacto_tss_id?: string | null
          cuenta_pago_defecto_id?: string | null
          cuenta_salarios_por_pagar_id?: string | null
          frecuencia_defecto?: string
          id?: number
          registrar_provisiones?: boolean
          riesgo_laboral?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_config_empresa_contacto_dgii_id_fkey"
            columns: ["contacto_dgii_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_config_empresa_contacto_infotep_id_fkey"
            columns: ["contacto_infotep_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_config_empresa_contacto_tss_id_fkey"
            columns: ["contacto_tss_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_config_empresa_cuenta_pago_defecto_id_fkey"
            columns: ["cuenta_pago_defecto_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_config_empresa_cuenta_salarios_por_pagar_id_fkey"
            columns: ["cuenta_salarios_por_pagar_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_mapeo_contable: {
        Row: {
          concepto_id: string
          creado_en: string
          cuenta_gasto_id: string | null
          cuenta_pasivo_id: string | null
          id: string
          segmento: string
        }
        ComputedFields: never
        Insert: {
          concepto_id: string
          creado_en?: string
          cuenta_gasto_id?: string | null
          cuenta_pasivo_id?: string | null
          id?: string
          segmento: string
        }
        Update: {
          concepto_id?: string
          creado_en?: string
          cuenta_gasto_id?: string | null
          cuenta_pasivo_id?: string | null
          id?: string
          segmento?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_mapeo_contable_concepto_id_fkey"
            columns: ["concepto_id"]
            isOneToOne: false
            referencedRelation: "nomina_conceptos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_mapeo_contable_cuenta_gasto_id_fkey"
            columns: ["cuenta_gasto_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_mapeo_contable_cuenta_pasivo_id_fkey"
            columns: ["cuenta_pasivo_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_parametros_rd: {
        Row: {
          actualizado_en: string
          anio: number
          dias_mes_laboral: number
          escala_isr_anual: NonNullable<Json>
          horas_dia_laboral: number
          salario_minimo: number
          tasa_afp_empleado: number
          tasa_afp_empleador: number
          tasa_infotep: number
          tasa_sfs_empleado: number
          tasa_sfs_empleador: number
          tasa_srl_tipo_1: number
          tasa_srl_tipo_2: number
          tasa_srl_tipo_3: number
          tasa_srl_tipo_4: number
          tope_afp_mensual: number
          tope_sfs_mensual: number
          tope_srl_mensual: number
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          anio: number
          dias_mes_laboral: number
          escala_isr_anual: NonNullable<Json>
          horas_dia_laboral: number
          salario_minimo: number
          tasa_afp_empleado: number
          tasa_afp_empleador: number
          tasa_infotep: number
          tasa_sfs_empleado: number
          tasa_sfs_empleador: number
          tasa_srl_tipo_1: number
          tasa_srl_tipo_2: number
          tasa_srl_tipo_3: number
          tasa_srl_tipo_4: number
          tope_afp_mensual: number
          tope_sfs_mensual: number
          tope_srl_mensual: number
        }
        Update: {
          actualizado_en?: string
          anio?: number
          dias_mes_laboral?: number
          escala_isr_anual?: NonNullable<Json>
          horas_dia_laboral?: number
          salario_minimo?: number
          tasa_afp_empleado?: number
          tasa_afp_empleador?: number
          tasa_infotep?: number
          tasa_sfs_empleado?: number
          tasa_sfs_empleador?: number
          tasa_srl_tipo_1?: number
          tasa_srl_tipo_2?: number
          tasa_srl_tipo_3?: number
          tasa_srl_tipo_4?: number
          tope_afp_mensual?: number
          tope_sfs_mensual?: number
          tope_srl_mensual?: number
        }
        Relationships: []
      }
      nomina_periodos: {
        Row: {
          anio_fiscal: number
          codigo: string
          creado_en: string
          creado_por: string | null
          estado: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago: string | null
          frecuencia: string
          id: string
          observaciones: string | null
          total_aportes_empleador: number
          total_costo_empresa: number
          total_deducciones: number
          total_ingresos: number
          total_neto: number
          total_provisiones: number
          total_salario: number
        }
        ComputedFields: never
        Insert: {
          anio_fiscal: number
          codigo: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha_fin: string
          fecha_inicio: string
          fecha_pago?: string | null
          frecuencia: string
          id?: string
          observaciones?: string | null
          total_aportes_empleador?: number
          total_costo_empresa?: number
          total_deducciones?: number
          total_ingresos?: number
          total_neto?: number
          total_provisiones?: number
          total_salario?: number
        }
        Update: {
          anio_fiscal?: number
          codigo?: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          fecha_fin?: string
          fecha_inicio?: string
          fecha_pago?: string | null
          frecuencia?: string
          id?: string
          observaciones?: string | null
          total_aportes_empleador?: number
          total_costo_empresa?: number
          total_deducciones?: number
          total_ingresos?: number
          total_neto?: number
          total_provisiones?: number
          total_salario?: number
        }
        Relationships: []
      }
      nomina_recibo_lineas: {
        Row: {
          cantidad: number | null
          clase: string
          concepto_id: string
          creado_en: string
          id: string
          monto: number
          notas: string | null
          orden: number
          origen: string
          porcentaje: number | null
          recibo_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad?: number | null
          clase: string
          concepto_id: string
          creado_en?: string
          id?: string
          monto: number
          notas?: string | null
          orden?: number
          origen: string
          porcentaje?: number | null
          recibo_id: string
        }
        Update: {
          cantidad?: number | null
          clase?: string
          concepto_id?: string
          creado_en?: string
          id?: string
          monto?: number
          notas?: string | null
          orden?: number
          origen?: string
          porcentaje?: number | null
          recibo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nomina_recibo_lineas_concepto_id_fkey"
            columns: ["concepto_id"]
            isOneToOne: false
            referencedRelation: "nomina_conceptos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibo_lineas_recibo_id_fkey"
            columns: ["recibo_id"]
            isOneToOne: false
            referencedRelation: "nomina_recibos"
            referencedColumns: ["id"]
          },
        ]
      }
      nomina_recibos: {
        Row: {
          asiento_id: string | null
          base_afp: number
          base_infotep: number
          base_isr: number
          base_sfs: number
          base_srl: number
          base_tss: number
          colilla_enviada_a: string | null
          colilla_enviada_en: string | null
          costo_total_empresa: number
          creado_en: string
          cuenta_pago_id: string | null
          cuenta_salarios_por_pagar_id: string | null
          dias_trabajados: number
          empleado_id: string
          estado: string
          fecha_pagado: string | null
          id: string
          neto_pagar: number
          pago_asiento_id: string | null
          periodo_id: string
          salario_base: number
          total_aportes_empleador: number
          total_deducciones: number
          total_ingresos: number
          total_provisiones: number
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          base_afp?: number
          base_infotep?: number
          base_isr?: number
          base_sfs?: number
          base_srl?: number
          base_tss?: number
          colilla_enviada_a?: string | null
          colilla_enviada_en?: string | null
          costo_total_empresa?: number
          creado_en?: string
          cuenta_pago_id?: string | null
          cuenta_salarios_por_pagar_id?: string | null
          dias_trabajados?: number
          empleado_id: string
          estado?: string
          fecha_pagado?: string | null
          id?: string
          neto_pagar?: number
          pago_asiento_id?: string | null
          periodo_id: string
          salario_base?: number
          total_aportes_empleador?: number
          total_deducciones?: number
          total_ingresos?: number
          total_provisiones?: number
        }
        Update: {
          asiento_id?: string | null
          base_afp?: number
          base_infotep?: number
          base_isr?: number
          base_sfs?: number
          base_srl?: number
          base_tss?: number
          colilla_enviada_a?: string | null
          colilla_enviada_en?: string | null
          costo_total_empresa?: number
          creado_en?: string
          cuenta_pago_id?: string | null
          cuenta_salarios_por_pagar_id?: string | null
          dias_trabajados?: number
          empleado_id?: string
          estado?: string
          fecha_pagado?: string | null
          id?: string
          neto_pagar?: number
          pago_asiento_id?: string | null
          periodo_id?: string
          salario_base?: number
          total_aportes_empleador?: number
          total_deducciones?: number
          total_ingresos?: number
          total_provisiones?: number
        }
        Relationships: [
          {
            foreignKeyName: "nomina_recibos_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibos_cuenta_pago_id_fkey"
            columns: ["cuenta_pago_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibos_cuenta_salarios_por_pagar_id_fkey"
            columns: ["cuenta_salarios_por_pagar_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibos_empleado_id_fkey"
            columns: ["empleado_id"]
            isOneToOne: false
            referencedRelation: "empleados"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibos_pago_asiento_id_fkey"
            columns: ["pago_asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nomina_recibos_periodo_id_fkey"
            columns: ["periodo_id"]
            isOneToOne: false
            referencedRelation: "nomina_periodos"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_credito_compra_lineas: {
        Row: {
          cantidad: number
          costo: number
          cuenta_id: string | null
          descripcion: string
          factura_proveedor_linea_id: string
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          nota_id: string
          orden: number
          producto_id: string | null
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          factura_proveedor_linea_id: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id: string
          orden?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Update: {
          cantidad?: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          factura_proveedor_linea_id?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id?: string
          orden?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_credito_compra_lineas_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_compra_lineas_factura_proveedor_linea_id_fkey"
            columns: ["factura_proveedor_linea_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor_lineas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_compra_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_compra_lineas_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_credito_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_compra_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_credito_venta_lineas: {
        Row: {
          cantidad: number
          costo_unitario: number
          descripcion: string
          descuento_pct: number
          factor_base: number
          factura_linea_id: string
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          nota_id: string
          orden: number
          precio: number
          producto_id: string | null
          subtotal: number
          total: number
          unidad_id: string | null
          unidad_nombre: string | null
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo_unitario?: number
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          factura_linea_id: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id: string
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Update: {
          cantidad?: number
          costo_unitario?: number
          descripcion?: string
          descuento_pct?: number
          factor_base?: number
          factura_linea_id?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id?: string
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
          unidad_id?: string | null
          unidad_nombre?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nota_credito_venta_lineas_factura_linea_id_fkey"
            columns: ["factura_linea_id"]
            isOneToOne: false
            referencedRelation: "factura_lineas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_venta_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_venta_lineas_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_credito_venta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_venta_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_credito_venta_lineas_unidad_id_fkey"
            columns: ["unidad_id"]
            isOneToOne: false
            referencedRelation: "producto_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      nota_debito_venta_lineas: {
        Row: {
          cantidad: number
          descripcion: string
          descuento_pct: number
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          nota_id: string
          orden: number
          precio: number
          producto_id: string | null
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id: string
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Update: {
          cantidad?: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          nota_id?: string
          orden?: number
          precio?: number
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "nota_debito_venta_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_debito_venta_lineas_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_debito_venta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nota_debito_venta_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_credito_compra: {
        Row: {
          almacen_id: string | null
          asiento_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          devuelve_inventario: boolean
          estado: string
          factura_proveedor_id: string
          fecha: string
          id: string
          itbis: number
          ncf: string | null
          notas: string | null
          numero: number
          otros_impuestos: number
          propina: number
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          asiento_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          devuelve_inventario?: boolean
          estado?: string
          factura_proveedor_id: string
          fecha?: string
          id?: string
          itbis?: number
          ncf?: string | null
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          total?: number
        }
        Update: {
          almacen_id?: string | null
          asiento_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          devuelve_inventario?: boolean
          estado?: string
          factura_proveedor_id?: string
          fecha?: string
          id?: string
          itbis?: number
          ncf?: string | null
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "notas_credito_compra_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_compra_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_compra_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_compra_factura_proveedor_id_fkey"
            columns: ["factura_proveedor_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_credito_venta: {
        Row: {
          almacen_id: string | null
          asiento_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          cuenta_reembolso_id: string | null
          devuelve_inventario: boolean
          estado: string
          factura_id: string
          fecha: string
          fecha_anulacion: string | null
          id: string
          itbis: number
          monto_reembolso_efectivo: number
          motivo_anulacion_id: string | null
          ncf: string
          notas: string | null
          numero: number
          otros_impuestos: number
          propina: number
          subtotal: number
          tipo_reembolso: string
          total: number
          turno_id: string | null
        }
        ComputedFields: never
        Insert: {
          almacen_id?: string | null
          asiento_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          cuenta_reembolso_id?: string | null
          devuelve_inventario?: boolean
          estado?: string
          factura_id: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          monto_reembolso_efectivo?: number
          motivo_anulacion_id?: string | null
          ncf: string
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          tipo_reembolso?: string
          total?: number
          turno_id?: string | null
        }
        Update: {
          almacen_id?: string | null
          asiento_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          cuenta_reembolso_id?: string | null
          devuelve_inventario?: boolean
          estado?: string
          factura_id?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          monto_reembolso_efectivo?: number
          motivo_anulacion_id?: string | null
          ncf?: string
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          tipo_reembolso?: string
          total?: number
          turno_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_credito_venta_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_cuenta_reembolso_id_fkey"
            columns: ["cuenta_reembolso_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_motivo_anulacion_id_fkey"
            columns: ["motivo_anulacion_id"]
            isOneToOne: false
            referencedRelation: "motivos_anulacion"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_credito_venta_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_debito_venta: {
        Row: {
          asiento_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          descuento: number
          estado: string
          factura_id: string
          fecha: string
          fecha_anulacion: string | null
          id: string
          itbis: number
          motivo_anulacion_id: string | null
          ncf: string
          notas: string | null
          numero: number
          otros_impuestos: number
          propina: number
          subtotal: number
          tipo: string
          total: number
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          estado?: string
          factura_id: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          motivo_anulacion_id?: string | null
          ncf: string
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          tipo: string
          total?: number
        }
        Update: {
          asiento_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          descuento?: number
          estado?: string
          factura_id?: string
          fecha?: string
          fecha_anulacion?: string | null
          id?: string
          itbis?: number
          motivo_anulacion_id?: string | null
          ncf?: string
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          tipo?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "notas_debito_venta_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_debito_venta_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_debito_venta_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_debito_venta_motivo_anulacion_id_fkey"
            columns: ["motivo_anulacion_id"]
            isOneToOne: false
            referencedRelation: "motivos_anulacion"
            referencedColumns: ["id"]
          },
        ]
      }
      numeraciones: {
        Row: {
          activa: boolean
          hasta: number | null
          id: string
          nombre: string
          prefijo: string
          siguiente: number
          tipo_comprobante: string
          vence: string | null
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          hasta?: number | null
          id?: string
          nombre: string
          prefijo: string
          siguiente?: number
          tipo_comprobante: string
          vence?: string | null
        }
        Update: {
          activa?: boolean
          hasta?: number | null
          id?: string
          nombre?: string
          prefijo?: string
          siguiente?: number
          tipo_comprobante?: string
          vence?: string | null
        }
        Relationships: []
      }
      orden_compra_lineas: {
        Row: {
          cantidad: number
          costo: number
          cuenta_id: string | null
          descripcion: string
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          orden: number
          orden_id: string
          producto_id: string | null
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          orden_id: string
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Update: {
          cantidad?: number
          costo?: number
          cuenta_id?: string | null
          descripcion?: string
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          orden_id?: string
          producto_id?: string | null
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "orden_compra_lineas_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orden_compra_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orden_compra_lineas_orden_id_fkey"
            columns: ["orden_id"]
            isOneToOne: false
            referencedRelation: "ordenes_compra"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orden_compra_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      ordenes_compra: {
        Row: {
          contacto_id: string
          creado_en: string
          creado_por: string | null
          estado: string
          factura_proveedor_id: string | null
          fecha: string
          fecha_entrega: string
          id: string
          itbis: number
          notas: string | null
          numero: number
          otros_impuestos: number
          propina: number
          subtotal: number
          terminos: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          factura_proveedor_id?: string | null
          fecha?: string
          fecha_entrega?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          terminos?: string | null
          total?: number
        }
        Update: {
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          estado?: string
          factura_proveedor_id?: string | null
          fecha?: string
          fecha_entrega?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          terminos?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "ordenes_compra_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordenes_compra_factura_proveedor_id_fkey"
            columns: ["factura_proveedor_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_proveedor_aplicacion_retenciones: {
        Row: {
          aplicacion_id: string
          base: number
          id: string
          monto: number
          porcentaje: number
          retencion_id: string
        }
        ComputedFields: never
        Insert: {
          aplicacion_id: string
          base?: number
          id?: string
          monto: number
          porcentaje?: number
          retencion_id: string
        }
        Update: {
          aplicacion_id?: string
          base?: number
          id?: string
          monto?: number
          porcentaje?: number
          retencion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pago_proveedor_aplicacion_retenciones_aplicacion_id_fkey"
            columns: ["aplicacion_id"]
            isOneToOne: false
            referencedRelation: "pago_proveedor_aplicaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_proveedor_aplicacion_retenciones_retencion_id_fkey"
            columns: ["retencion_id"]
            isOneToOne: false
            referencedRelation: "retenciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_proveedor_aplicaciones: {
        Row: {
          factura_proveedor_id: string
          id: string
          monto: number
          pago_id: string
          retenido: number
        }
        ComputedFields: never
        Insert: {
          factura_proveedor_id: string
          id?: string
          monto: number
          pago_id: string
          retenido?: number
        }
        Update: {
          factura_proveedor_id?: string
          id?: string
          monto?: number
          pago_id?: string
          retenido?: number
        }
        Relationships: [
          {
            foreignKeyName: "pago_proveedor_aplicaciones_factura_proveedor_id_fkey"
            columns: ["factura_proveedor_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_proveedor_aplicaciones_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_proveedor_retenciones: {
        Row: {
          base: number
          id: string
          monto: number
          pago_id: string
          porcentaje: number
          retencion_id: string
        }
        ComputedFields: never
        Insert: {
          base?: number
          id?: string
          monto: number
          pago_id: string
          porcentaje?: number
          retencion_id: string
        }
        Update: {
          base?: number
          id?: string
          monto?: number
          pago_id?: string
          porcentaje?: number
          retencion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pago_proveedor_retenciones_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos_proveedor"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_proveedor_retenciones_retencion_id_fkey"
            columns: ["retencion_id"]
            isOneToOne: false
            referencedRelation: "retenciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_recibido_aplicacion_retenciones: {
        Row: {
          aplicacion_id: string
          base: number
          id: string
          monto: number
          porcentaje: number
          retencion_id: string
        }
        ComputedFields: never
        Insert: {
          aplicacion_id: string
          base?: number
          id?: string
          monto: number
          porcentaje?: number
          retencion_id: string
        }
        Update: {
          aplicacion_id?: string
          base?: number
          id?: string
          monto?: number
          porcentaje?: number
          retencion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pago_recibido_aplicacion_retenciones_aplicacion_id_fkey"
            columns: ["aplicacion_id"]
            isOneToOne: false
            referencedRelation: "pago_recibido_aplicaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_recibido_aplicacion_retenciones_retencion_id_fkey"
            columns: ["retencion_id"]
            isOneToOne: false
            referencedRelation: "retenciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_recibido_aplicaciones: {
        Row: {
          factura_id: string
          id: string
          monto: number
          pago_id: string
          retenido: number
        }
        ComputedFields: never
        Insert: {
          factura_id: string
          id?: string
          monto: number
          pago_id: string
          retenido?: number
        }
        Update: {
          factura_id?: string
          id?: string
          monto?: number
          pago_id?: string
          retenido?: number
        }
        Relationships: [
          {
            foreignKeyName: "pago_recibido_aplicaciones_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_recibido_aplicaciones_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos_recibidos"
            referencedColumns: ["id"]
          },
        ]
      }
      pago_recibido_retenciones: {
        Row: {
          base: number
          id: string
          monto: number
          pago_id: string
          porcentaje: number
          retencion_id: string
        }
        ComputedFields: never
        Insert: {
          base?: number
          id?: string
          monto: number
          pago_id: string
          porcentaje?: number
          retencion_id: string
        }
        Update: {
          base?: number
          id?: string
          monto?: number
          pago_id?: string
          porcentaje?: number
          retencion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pago_recibido_retenciones_pago_id_fkey"
            columns: ["pago_id"]
            isOneToOne: false
            referencedRelation: "pagos_recibidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pago_recibido_retenciones_retencion_id_fkey"
            columns: ["retencion_id"]
            isOneToOne: false
            referencedRelation: "retenciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_proveedor: {
        Row: {
          asiento_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          cuenta_id: string
          estado: string
          factura_proveedor_id: string | null
          fecha: string
          id: string
          metodo: string
          monto: number
          notas: string | null
          numero: number
          retenido: number
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          cuenta_id: string
          estado?: string
          factura_proveedor_id?: string | null
          fecha?: string
          id?: string
          metodo?: string
          monto: number
          notas?: string | null
          numero?: number
          retenido?: number
        }
        Update: {
          asiento_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          cuenta_id?: string
          estado?: string
          factura_proveedor_id?: string | null
          fecha?: string
          id?: string
          metodo?: string
          monto?: number
          notas?: string | null
          numero?: number
          retenido?: number
        }
        Relationships: [
          {
            foreignKeyName: "pagos_proveedor_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_proveedor_factura_proveedor_id_fkey"
            columns: ["factura_proveedor_id"]
            isOneToOne: false
            referencedRelation: "facturas_proveedor"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_recibidos: {
        Row: {
          asiento_id: string | null
          contacto_id: string
          creado_en: string
          creado_por: string | null
          cuenta_id: string
          estado: string
          factura_id: string | null
          fecha: string
          id: string
          metodo: string
          monto: number
          nota_debito_id: string | null
          notas: string | null
          numero: number
          retenido: number
          turno_id: string | null
        }
        ComputedFields: never
        Insert: {
          asiento_id?: string | null
          contacto_id: string
          creado_en?: string
          creado_por?: string | null
          cuenta_id: string
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          metodo?: string
          monto: number
          nota_debito_id?: string | null
          notas?: string | null
          numero?: number
          retenido?: number
          turno_id?: string | null
        }
        Update: {
          asiento_id?: string | null
          contacto_id?: string
          creado_en?: string
          creado_por?: string | null
          cuenta_id?: string
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          metodo?: string
          monto?: number
          nota_debito_id?: string | null
          notas?: string | null
          numero?: number
          retenido?: number
          turno_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_recibidos_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recibidos_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recibidos_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recibidos_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recibidos_nota_debito_id_fkey"
            columns: ["nota_debito_id"]
            isOneToOne: false
            referencedRelation: "notas_debito_venta"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recibidos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_recurrentes: {
        Row: {
          activo: boolean
          contacto_id: string | null
          creado_en: string
          creado_por: string | null
          cuenta_gasto_id: string
          cuenta_pago_id: string
          fecha_inicio: string
          frecuencia_meses: number
          id: string
          impuesto_id: string | null
          itbis_tasa: number
          nombre: string
          notas: string | null
          subtotal: number
          vigencia_hasta: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_gasto_id: string
          cuenta_pago_id: string
          fecha_inicio?: string
          frecuencia_meses: number
          id?: string
          impuesto_id?: string | null
          itbis_tasa?: number
          nombre: string
          notas?: string | null
          subtotal: number
          vigencia_hasta?: string | null
        }
        Update: {
          activo?: boolean
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string | null
          cuenta_gasto_id?: string
          cuenta_pago_id?: string
          fecha_inicio?: string
          frecuencia_meses?: number
          id?: string
          impuesto_id?: string | null
          itbis_tasa?: number
          nombre?: string
          notas?: string | null
          subtotal?: number
          vigencia_hasta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_recurrentes_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recurrentes_cuenta_gasto_id_fkey"
            columns: ["cuenta_gasto_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recurrentes_cuenta_pago_id_fkey"
            columns: ["cuenta_pago_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_recurrentes_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          creado_en: string
          nombre: string | null
          rol: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          nombre?: string | null
          rol: string
          user_id: string
        }
        Update: {
          creado_en?: string
          nombre?: string | null
          rol?: string
          user_id?: string
        }
        Relationships: []
      }
      periodos_contables: {
        Row: {
          actualizado_en: string
          cerrado_en: string | null
          cerrado_por: string | null
          estado: string
          periodo: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          cerrado_en?: string | null
          cerrado_por?: string | null
          estado?: string
          periodo: string
        }
        Update: {
          actualizado_en?: string
          cerrado_en?: string | null
          cerrado_por?: string | null
          estado?: string
          periodo?: string
        }
        Relationships: []
      }
      plantillas_impresion: {
        Row: {
          actualizado_en: string
          mostrar_logo: boolean
          notas_pie: string | null
          terminos: string | null
          tipo_documento: string
        }
        ComputedFields: never
        Insert: {
          actualizado_en?: string
          mostrar_logo?: boolean
          notas_pie?: string | null
          terminos?: string | null
          tipo_documento: string
        }
        Update: {
          actualizado_en?: string
          mostrar_logo?: boolean
          notas_pie?: string | null
          terminos?: string | null
          tipo_documento?: string
        }
        Relationships: []
      }
      pos_sync_operaciones: {
        Row: {
          client_uuid: string
          creado_en: string
          creado_por: string
          payload: NonNullable<Json>
          resultado: NonNullable<Json>
          terminal_id: string
          tipo: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          client_uuid: string
          creado_en?: string
          creado_por: string
          payload: NonNullable<Json>
          resultado: NonNullable<Json>
          terminal_id: string
          tipo: string
          turno_id: string
        }
        Update: {
          client_uuid?: string
          creado_en?: string
          creado_por?: string
          payload?: NonNullable<Json>
          resultado?: NonNullable<Json>
          terminal_id?: string
          tipo?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_sync_operaciones_terminal_id_fkey"
            columns: ["terminal_id"]
            isOneToOne: false
            referencedRelation: "pos_terminales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sync_operaciones_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_terminales: {
        Row: {
          activa: boolean
          actualizado_en: string
          almacen_id: string
          centro_costo_id: string | null
          contacto_defecto_id: string
          creado_en: string
          cuenta_cierre_id: string | null
          cuenta_efectivo_id: string
          cuenta_tarjeta_credito_id: string | null
          cuenta_tarjeta_debito_id: string | null
          cuenta_transferencia_id: string | null
          id: string
          lista_precio_defecto_id: string | null
          nombre: string
          numeracion_defecto_id: string
          plantilla_ticket: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          actualizado_en?: string
          almacen_id: string
          centro_costo_id?: string | null
          contacto_defecto_id: string
          creado_en?: string
          cuenta_cierre_id?: string | null
          cuenta_efectivo_id: string
          cuenta_tarjeta_credito_id?: string | null
          cuenta_tarjeta_debito_id?: string | null
          cuenta_transferencia_id?: string | null
          id?: string
          lista_precio_defecto_id?: string | null
          nombre: string
          numeracion_defecto_id: string
          plantilla_ticket?: NonNullable<Json>
        }
        Update: {
          activa?: boolean
          actualizado_en?: string
          almacen_id?: string
          centro_costo_id?: string | null
          contacto_defecto_id?: string
          creado_en?: string
          cuenta_cierre_id?: string | null
          cuenta_efectivo_id?: string
          cuenta_tarjeta_credito_id?: string | null
          cuenta_tarjeta_debito_id?: string | null
          cuenta_transferencia_id?: string | null
          id?: string
          lista_precio_defecto_id?: string | null
          nombre?: string
          numeracion_defecto_id?: string
          plantilla_ticket?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pos_terminales_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_contacto_defecto_id_fkey"
            columns: ["contacto_defecto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_cuenta_cierre_id_fkey"
            columns: ["cuenta_cierre_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_cuenta_efectivo_id_fkey"
            columns: ["cuenta_efectivo_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_cuenta_tarjeta_credito_id_fkey"
            columns: ["cuenta_tarjeta_credito_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_cuenta_tarjeta_debito_id_fkey"
            columns: ["cuenta_tarjeta_debito_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_cuenta_transferencia_id_fkey"
            columns: ["cuenta_transferencia_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_lista_precio_defecto_id_fkey"
            columns: ["lista_precio_defecto_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_terminales_numeracion_defecto_id_fkey"
            columns: ["numeracion_defecto_id"]
            isOneToOne: false
            referencedRelation: "numeraciones"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_turno_movimientos: {
        Row: {
          asiento_id: string
          client_uuid: string | null
          contacto_id: string | null
          creado_en: string
          creado_por: string
          cuenta_contrapartida_id: string
          factura_id: string | null
          gasto_menor_id: string | null
          id: string
          monto: number
          motivo: string
          notas: string | null
          numero: number
          pago_recibido_id: string | null
          tipo: string
          turno_id: string
        }
        ComputedFields: never
        Insert: {
          asiento_id: string
          client_uuid?: string | null
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string
          cuenta_contrapartida_id: string
          factura_id?: string | null
          gasto_menor_id?: string | null
          id?: string
          monto: number
          motivo: string
          notas?: string | null
          numero?: number
          pago_recibido_id?: string | null
          tipo: string
          turno_id: string
        }
        Update: {
          asiento_id?: string
          client_uuid?: string | null
          contacto_id?: string | null
          creado_en?: string
          creado_por?: string
          cuenta_contrapartida_id?: string
          factura_id?: string | null
          gasto_menor_id?: string | null
          id?: string
          monto?: number
          motivo?: string
          notas?: string | null
          numero?: number
          pago_recibido_id?: string | null
          tipo?: string
          turno_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_turno_movimientos_asiento_id_fkey"
            columns: ["asiento_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_cuenta_contrapartida_id_fkey"
            columns: ["cuenta_contrapartida_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_gasto_menor_id_fkey"
            columns: ["gasto_menor_id"]
            isOneToOne: false
            referencedRelation: "gastos_menores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_pago_recibido_id_fkey"
            columns: ["pago_recibido_id"]
            isOneToOne: false
            referencedRelation: "pagos_recibidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turno_movimientos_turno_id_fkey"
            columns: ["turno_id"]
            isOneToOne: false
            referencedRelation: "pos_turnos"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_turnos: {
        Row: {
          abierto_en: string
          abierto_por: string
          asiento_apertura_id: string | null
          asiento_diferencia_id: string | null
          asiento_traslado_id: string | null
          base_inicial: number
          cerrado_en: string | null
          cerrado_por: string | null
          diferencia: number | null
          efectivo_esperado: number | null
          efectivo_real: number | null
          estado: string
          id: string
          numero: number
          observaciones: string | null
          terminal_id: string
        }
        ComputedFields: never
        Insert: {
          abierto_en?: string
          abierto_por?: string
          asiento_apertura_id?: string | null
          asiento_diferencia_id?: string | null
          asiento_traslado_id?: string | null
          base_inicial?: number
          cerrado_en?: string | null
          cerrado_por?: string | null
          diferencia?: number | null
          efectivo_esperado?: number | null
          efectivo_real?: number | null
          estado?: string
          id?: string
          numero?: number
          observaciones?: string | null
          terminal_id: string
        }
        Update: {
          abierto_en?: string
          abierto_por?: string
          asiento_apertura_id?: string | null
          asiento_diferencia_id?: string | null
          asiento_traslado_id?: string | null
          base_inicial?: number
          cerrado_en?: string | null
          cerrado_por?: string | null
          diferencia?: number | null
          efectivo_esperado?: number | null
          efectivo_real?: number | null
          estado?: string
          id?: string
          numero?: number
          observaciones?: string | null
          terminal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_turnos_asiento_apertura_id_fkey"
            columns: ["asiento_apertura_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turnos_asiento_diferencia_id_fkey"
            columns: ["asiento_diferencia_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turnos_asiento_traslado_id_fkey"
            columns: ["asiento_traslado_id"]
            isOneToOne: false
            referencedRelation: "asientos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_turnos_terminal_id_fkey"
            columns: ["terminal_id"]
            isOneToOne: false
            referencedRelation: "pos_terminales"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_codigos_barra: {
        Row: {
          codigo: string
          creado_en: string
          id: string
          principal: boolean
          producto_id: string
          unidad_id: string | null
        }
        ComputedFields: never
        Insert: {
          codigo: string
          creado_en?: string
          id?: string
          principal?: boolean
          producto_id: string
          unidad_id?: string | null
        }
        Update: {
          codigo?: string
          creado_en?: string
          id?: string
          principal?: boolean
          producto_id?: string
          unidad_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "producto_codigos_barra_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_codigos_barra_unidad_id_fkey"
            columns: ["unidad_id"]
            isOneToOne: false
            referencedRelation: "producto_unidades"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_precios: {
        Row: {
          lista_id: string
          precio: number
          producto_id: string
        }
        ComputedFields: never
        Insert: {
          lista_id: string
          precio: number
          producto_id: string
        }
        Update: {
          lista_id?: string
          precio?: number
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "producto_precios_lista_id_fkey"
            columns: ["lista_id"]
            isOneToOne: false
            referencedRelation: "listas_precios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "producto_precios_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      producto_unidades: {
        Row: {
          activa: boolean
          creado_en: string
          es_compra: boolean
          es_venta: boolean
          factor_base: number
          id: string
          nombre: string
          precio: number | null
          producto_id: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          creado_en?: string
          es_compra?: boolean
          es_venta?: boolean
          factor_base: number
          id?: string
          nombre: string
          precio?: number | null
          producto_id: string
        }
        Update: {
          activa?: boolean
          creado_en?: string
          es_compra?: boolean
          es_venta?: boolean
          factor_base?: number
          id?: string
          nombre?: string
          precio?: number | null
          producto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "producto_unidades_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      productos: {
        Row: {
          activo: boolean
          almacen_id: string | null
          cantidad: number
          categoria_id: string | null
          costo: number
          costo_promedio: number
          creado_en: string
          cuenta_costo_id: string | null
          cuenta_ingreso_id: string | null
          cuenta_inventario_id: string | null
          descripcion: string | null
          favorito_pos: boolean
          id: string
          imagen_path: string | null
          impuesto_id: string | null
          inventariable: boolean
          itbis_tasa: number
          marca: string | null
          nombre: string
          precio: number
          referencia: string | null
          tipo: string
          ubicacion: string | null
          unidad_medida: string
          valor_inventario: number
          vende_negativo: boolean
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          almacen_id?: string | null
          cantidad?: number
          categoria_id?: string | null
          costo?: number
          costo_promedio?: number
          creado_en?: string
          cuenta_costo_id?: string | null
          cuenta_ingreso_id?: string | null
          cuenta_inventario_id?: string | null
          descripcion?: string | null
          favorito_pos?: boolean
          id?: string
          imagen_path?: string | null
          impuesto_id?: string | null
          inventariable?: boolean
          itbis_tasa?: number
          marca?: string | null
          nombre: string
          precio?: number
          referencia?: string | null
          tipo?: string
          ubicacion?: string | null
          unidad_medida?: string
          valor_inventario?: number
          vende_negativo?: boolean
        }
        Update: {
          activo?: boolean
          almacen_id?: string | null
          cantidad?: number
          categoria_id?: string | null
          costo?: number
          costo_promedio?: number
          creado_en?: string
          cuenta_costo_id?: string | null
          cuenta_ingreso_id?: string | null
          cuenta_inventario_id?: string | null
          descripcion?: string | null
          favorito_pos?: boolean
          id?: string
          imagen_path?: string | null
          impuesto_id?: string | null
          inventariable?: boolean
          itbis_tasa?: number
          marca?: string | null
          nombre?: string
          precio?: number
          referencia?: string | null
          tipo?: string
          ubicacion?: string | null
          unidad_medida?: string
          valor_inventario?: number
          vende_negativo?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "productos_almacen_id_fkey"
            columns: ["almacen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_cuenta_costo_id_fkey"
            columns: ["cuenta_costo_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_cuenta_ingreso_id_fkey"
            columns: ["cuenta_ingreso_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_cuenta_inventario_id_fkey"
            columns: ["cuenta_inventario_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productos_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
        ]
      }
      remision_lineas: {
        Row: {
          cantidad: number
          descripcion: string
          descuento_pct: number
          id: string
          impuesto_id: string | null
          itbis: number
          itbis_tasa: number
          orden: number
          precio: number
          producto_id: string | null
          remision_id: string
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          remision_id: string
          subtotal?: number
          total?: number
        }
        Update: {
          cantidad?: number
          descripcion?: string
          descuento_pct?: number
          id?: string
          impuesto_id?: string | null
          itbis?: number
          itbis_tasa?: number
          orden?: number
          precio?: number
          producto_id?: string | null
          remision_id?: string
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "remision_lineas_impuesto_id_fkey"
            columns: ["impuesto_id"]
            isOneToOne: false
            referencedRelation: "impuestos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remision_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remision_lineas_remision_id_fkey"
            columns: ["remision_id"]
            isOneToOne: false
            referencedRelation: "remisiones"
            referencedColumns: ["id"]
          },
        ]
      }
      remisiones: {
        Row: {
          centro_costo_id: string | null
          contacto_id: string
          cotizacion_id: string | null
          creado_en: string
          creado_por: string | null
          estado: string
          factura_id: string | null
          fecha: string
          id: string
          itbis: number
          notas: string | null
          numero: number
          otros_impuestos: number
          propina: number
          subtotal: number
          terminos: string | null
          total: number
          vencimiento: string
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          centro_costo_id?: string | null
          contacto_id: string
          cotizacion_id?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          terminos?: string | null
          total?: number
          vencimiento: string
          vendedor_id?: string | null
        }
        Update: {
          centro_costo_id?: string | null
          contacto_id?: string
          cotizacion_id?: string | null
          creado_en?: string
          creado_por?: string | null
          estado?: string
          factura_id?: string | null
          fecha?: string
          id?: string
          itbis?: number
          notas?: string | null
          numero?: number
          otros_impuestos?: number
          propina?: number
          subtotal?: number
          terminos?: string | null
          total?: number
          vencimiento?: string
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "remisiones_centro_costo_id_fkey"
            columns: ["centro_costo_id"]
            isOneToOne: false
            referencedRelation: "centros_costo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remisiones_contacto_id_fkey"
            columns: ["contacto_id"]
            isOneToOne: false
            referencedRelation: "contactos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remisiones_cotizacion_id_fkey"
            columns: ["cotizacion_id"]
            isOneToOne: false
            referencedRelation: "cotizaciones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remisiones_factura_id_fkey"
            columns: ["factura_id"]
            isOneToOne: false
            referencedRelation: "facturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remisiones_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "vendedores"
            referencedColumns: ["id"]
          },
        ]
      }
      retenciones: {
        Row: {
          activa: boolean
          creado_en: string
          cuenta_anticipo_id: string | null
          cuenta_id: string
          id: string
          nombre: string
          porcentaje: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          activa?: boolean
          creado_en?: string
          cuenta_anticipo_id?: string | null
          cuenta_id: string
          id?: string
          nombre: string
          porcentaje: number
          tipo: string
        }
        Update: {
          activa?: boolean
          creado_en?: string
          cuenta_anticipo_id?: string | null
          cuenta_id?: string
          id?: string
          nombre?: string
          porcentaje?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "retenciones_cuenta_anticipo_id_fkey"
            columns: ["cuenta_anticipo_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retenciones_cuenta_id_fkey"
            columns: ["cuenta_id"]
            isOneToOne: false
            referencedRelation: "cuentas"
            referencedColumns: ["id"]
          },
        ]
      }
      tasas_cambio: {
        Row: {
          creado_en: string
          fecha: string
          id: string
          moneda_codigo: string
          tasa: number
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          fecha?: string
          id?: string
          moneda_codigo: string
          tasa: number
        }
        Update: {
          creado_en?: string
          fecha?: string
          id?: string
          moneda_codigo?: string
          tasa?: number
        }
        Relationships: [
          {
            foreignKeyName: "tasas_cambio_moneda_codigo_fkey"
            columns: ["moneda_codigo"]
            isOneToOne: false
            referencedRelation: "monedas"
            referencedColumns: ["codigo"]
          },
        ]
      }
      terminos_pago: {
        Row: {
          activo: boolean
          creado_en: string
          dias: number
          id: string
          nombre: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          dias?: number
          id?: string
          nombre: string
        }
        Update: {
          activo?: boolean
          creado_en?: string
          dias?: number
          id?: string
          nombre?: string
        }
        Relationships: []
      }
      tipos_entrada_diario: {
        Row: {
          activo: boolean
          creado_en: string
          id: string
          nombre: string
          prefijo: string
          siguiente: number
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          id?: string
          nombre: string
          prefijo: string
          siguiente?: number
        }
        Update: {
          activo?: boolean
          creado_en?: string
          id?: string
          nombre?: string
          prefijo?: string
          siguiente?: number
        }
        Relationships: []
      }
      transferencia_inventario_lineas: {
        Row: {
          cantidad: number
          id: string
          producto_id: string
          transferencia_id: string
        }
        ComputedFields: never
        Insert: {
          cantidad: number
          id?: string
          producto_id: string
          transferencia_id: string
        }
        Update: {
          cantidad?: number
          id?: string
          producto_id?: string
          transferencia_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transferencia_inventario_lineas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencia_inventario_lineas_transferencia_id_fkey"
            columns: ["transferencia_id"]
            isOneToOne: false
            referencedRelation: "transferencias_inventario"
            referencedColumns: ["id"]
          },
        ]
      }
      transferencias_inventario: {
        Row: {
          creado_en: string
          creado_por: string | null
          destino_id: string
          estado: string
          fecha: string
          id: string
          numero: number
          observaciones: string | null
          origen_id: string
        }
        ComputedFields: never
        Insert: {
          creado_en?: string
          creado_por?: string | null
          destino_id: string
          estado?: string
          fecha?: string
          id?: string
          numero?: number
          observaciones?: string | null
          origen_id: string
        }
        Update: {
          creado_en?: string
          creado_por?: string | null
          destino_id?: string
          estado?: string
          fecha?: string
          id?: string
          numero?: number
          observaciones?: string | null
          origen_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transferencias_inventario_destino_id_fkey"
            columns: ["destino_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_inventario_origen_id_fkey"
            columns: ["origen_id"]
            isOneToOne: false
            referencedRelation: "almacenes"
            referencedColumns: ["id"]
          },
        ]
      }
      vendedores: {
        Row: {
          activo: boolean
          creado_en: string
          id: string
          identificacion: string | null
          nombre: string
          observacion: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          creado_en?: string
          id?: string
          identificacion?: string | null
          nombre: string
          observacion?: string | null
        }
        Update: {
          activo?: boolean
          creado_en?: string
          id?: string
          identificacion?: string | null
          nombre?: string
          observacion?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _actualizar_contacto_limite: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      _actualizar_producto_con_impuestos: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      _actualizar_producto_con_inventario_inicial: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      _actualizar_producto_sin_impuestos: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      _almacen_principal: { Args: Record<PropertyKey, never>; Returns: string }
      _anular_documento_ajustes: {
        Args: { p_fecha?: string; p_id: string; p_tipo: string }
        Returns: string
      }
      _anular_documento_ajustes_base: {
        Args: { p_id: string; p_tipo: string }
        Returns: string
      }
      _anular_documento_base: {
        Args: { p_id: string; p_tipo: string }
        Returns: string
      }
      _aplicar_deltas_saldos: { Args: { p_deltas: Json }; Returns: undefined }
      _aplicar_entrada_combo_inventario: {
        Args: {
          p_almacen_id: string
          p_asiento_id?: string
          p_cantidad_base: number
          p_centro_costo_id?: string
          p_combo_id: string
          p_descripcion: string
          p_documento_ref: string
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
        }
        Returns: number
      }
      _aplicar_entrada_inventario: {
        Args: {
          p_almacen_id: string
          p_asiento_id?: string
          p_cantidad_base: number
          p_centro_costo_id?: string
          p_descripcion: string
          p_documento_ref: string
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
          p_producto_id: string
          p_valor_entrada: number
        }
        Returns: number
      }
      _aplicar_retiro_inventario_exacto: {
        Args: {
          p_almacen_id: string
          p_asiento_id?: string
          p_cantidad_base: number
          p_centro_costo_id?: string
          p_descripcion: string
          p_documento_ref: string
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
          p_producto_id: string
          p_valor_retiro: number
        }
        Returns: number
      }
      _aplicar_salida_combo_inventario: {
        Args: {
          p_almacen_id: string
          p_asiento_id?: string
          p_cantidad_base: number
          p_combo_id: string
          p_descripcion: string
          p_documento_ref: string
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
        }
        Returns: number
      }
      _aplicar_salida_inventario: {
        Args: {
          p_almacen_id: string
          p_asiento_id?: string
          p_cantidad_base: number
          p_costo_unitario?: number
          p_descripcion: string
          p_documento_ref: string
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
          p_producto_id: string
        }
        Returns: number
      }
      _conciliacion_lineas: { Args: { p_lineas: Json }; Returns: string[] }
      _costo_combo: {
        Args: { p_cantidad_base: number; p_combo_id: string }
        Returns: number
      }
      _crear_ajuste_inventario_base: { Args: { p: Json }; Returns: string }
      _crear_asiento: {
        Args: {
          p_descripcion: string
          p_fecha: string
          p_lineas: Json
          p_origen_id: string
          p_origen_tipo: string
        }
        Returns: string
      }
      _crear_asiento_recosteo: {
        Args: {
          p_centro_costo_id?: string
          p_cuenta_costo: string
          p_cuenta_inventario: string
          p_delta_cogs: number
          p_descripcion: string
          p_fecha: string
          p_origen_id: string
          p_producto_id: string
        }
        Returns: string
      }
      _crear_contacto_limite: { Args: { p: Json }; Returns: string }
      _crear_documento_no_contable: {
        Args: { p: Json; p_tipo: string }
        Returns: string
      }
      _crear_documento_no_contable_sin_impuestos: {
        Args: { p: Json; p_tipo: string }
        Returns: string
      }
      _crear_factura_proveedor_sin_impuestos: {
        Args: { p: Json }
        Returns: string
      }
      _crear_factura_sin_control_stock: { Args: { p: Json }; Returns: string }
      _crear_factura_sin_impuestos: { Args: { p: Json }; Returns: string }
      _crear_gasto_menor_sin_impuestos: { Args: { p: Json }; Returns: string }
      _crear_nota_credito_compra_sin_impuestos: {
        Args: { p: Json }
        Returns: string
      }
      _crear_nota_credito_venta_sin_impuestos: {
        Args: { p: Json }
        Returns: string
      }
      _crear_nota_debito_venta_sin_impuestos: {
        Args: { p: Json }
        Returns: string
      }
      _crear_orden_compra_sin_impuestos: { Args: { p: Json }; Returns: string }
      _crear_producto_con_impuestos: { Args: { p: Json }; Returns: string }
      _crear_producto_con_inventario_inicial: {
        Args: { p: Json }
        Returns: string
      }
      _crear_producto_sin_impuestos: { Args: { p: Json }; Returns: string }
      _cuenta_conciliacion: {
        Args: {
          p_codigo: string
          p_cuenta_id: string
          p_naturaleza: string
          p_nombre: string
          p_padre_codigo: string
          p_tipo: string
        }
        Returns: string
      }
      _cuenta_config: { Args: { p_clave: string }; Returns: string }
      _disponibilidad_combo: {
        Args: { p_almacen_id: string; p_combo_id: string }
        Returns: number
      }
      _editar_documento_no_contable: {
        Args: { p: Json; p_tipo: string }
        Returns: string
      }
      _editar_documento_no_contable_sin_impuestos: {
        Args: { p: Json; p_tipo: string }
        Returns: string
      }
      _guardar_conciliacion_cabecera: {
        Args: {
          p_conciliacion_id: string
          p_cuenta_entradas: string
          p_cuenta_gastos: string
          p_cuenta_id: string
          p_cuenta_impuestos: string
          p_desde: string
          p_entradas: number
          p_gastos: number
          p_hasta: string
          p_impuestos: number
          p_saldo: number
        }
        Returns: string
      }
      _impuesto_id_por_tasa: { Args: { p_tasa: number }; Returns: string }
      _impuestos_actualizar_totales: {
        Args: {
          p_clave: string
          p_documento_id: string
          p_tabla_documento: string
          p_tabla_lineas: string
        }
        Returns: undefined
      }
      _impuestos_dividir_asiento: {
        Args: {
          p_asiento_id: string
          p_clave: string
          p_cuenta_impuesto: string
          p_documento_id: string
          p_etiqueta: string
          p_lado: string
          p_tabla_lineas: string
        }
        Returns: undefined
      }
      _impuestos_preparar: { Args: { p_lineas: Json }; Returns: Json }
      _impuestos_preparar_fuente: {
        Args: { p_clave: string; p_lineas: Json; p_tabla: string }
        Returns: Json
      }
      _impuestos_sincronizar: {
        Args: { p_clave: string; p_documento_id: string; p_tabla: string }
        Returns: undefined
      }
      _mover_combo_existencia: {
        Args: {
          p_almacen_id: string
          p_cantidad_base: number
          p_combo_id: string
        }
        Returns: undefined
      }
      _mover_existencia: {
        Args: {
          p_almacen_id: string
          p_cantidad: number
          p_producto_id: string
        }
        Returns: undefined
      }
      _nomina_concepto_id: { Args: { p_codigo: string }; Returns: string }
      _nomina_contacto_empleado: {
        Args: {
          p_empleado: Omit<
            Database["public"]["Tables"]["empleados"]["Row"],
            Database["public"]["Tables"]["empleados"]["ComputedFields"]
          >
        }
        Returns: string
      }
      _nomina_crear_asiento: {
        Args: {
          p_codigo: string
          p_descripcion: string
          p_fecha: string
          p_lineas: Json
          p_origen_id: string
          p_origen_tipo: string
          p_tipo_entrada_id: string
        }
        Returns: string
      }
      _nomina_insertar_linea: {
        Args: {
          p_cantidad: number
          p_clase: string
          p_concepto_id: string
          p_monto: number
          p_orden: number
          p_origen: string
          p_porcentaje: number
          p_recibo_id: string
        }
        Returns: string
      }
      _nomina_numero: {
        Args: { p_mensaje: string; p_valor: string }
        Returns: number
      }
      _nomina_recalcular_periodo: {
        Args: { p_periodo_id: string }
        Returns: undefined
      }
      _nomina_revertir_asiento: {
        Args: { p_asiento_id: string; p_origen_id: string }
        Returns: string
      }
      _nomina_sincronizar_contacto: {
        Args: {
          p_contacto_id: string
          p_empleado: Omit<
            Database["public"]["Tables"]["empleados"]["Row"],
            Database["public"]["Tables"]["empleados"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      _nomina_uuid: {
        Args: { p_mensaje: string; p_valor: string }
        Returns: string
      }
      _nomina_validar_cuenta: {
        Args: {
          p_concepto: string
          p_cuenta_id: string
          p_segmento: string
          p_tipo: string
        }
        Returns: undefined
      }
      _nomina_validar_empleado: {
        Args: {
          p_empleado: Omit<
            Database["public"]["Tables"]["empleados"]["Row"],
            Database["public"]["Tables"]["empleados"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      _pos_booleano: {
        Args: { p_defecto: boolean; p_valor: string }
        Returns: boolean
      }
      _pos_empresa: { Args: Record<PropertyKey, never>; Returns: Json }
      _pos_monto: { Args: { p_valor: string }; Returns: number }
      _pos_plantilla_ticket: {
        Args: { p_actual: Json; p_nueva: Json }
        Returns: Json
      }
      _pos_resolver_lineas: {
        Args: { p_lineas: Json; p_lista_precio_id: string }
        Returns: Json
      }
      _pos_resumen: { Args: { p_turno_id: string }; Returns: Json }
      _pos_usuario: { Args: { p_user_id: string }; Returns: string }
      _pos_validar_cuenta_cobro: {
        Args: {
          p_cuenta_efectivo_id: string
          p_cuenta_id: string
          p_etiqueta: string
          p_terminal_id: string
        }
        Returns: undefined
      }
      _precio_lista: {
        Args: {
          p_lista_id: string
          p_precio_base: number
          p_producto_id: string
        }
        Returns: number
      }
      _producto_guardar_ferreteria: {
        Args: { p: Json; p_es_alta: boolean; p_producto_id: string }
        Returns: undefined
      }
      _producto_guardar_minimos: {
        Args: { p: Json; p_almacen_id: string; p_producto_id: string }
        Returns: undefined
      }
      _reconstruir_saldos_precalculados: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      _registrar_movimiento_inventario: {
        Args: {
          p_almacen_id: string
          p_asiento_id: string
          p_cantidad: number
          p_cantidad_antes: number
          p_cantidad_despues: number
          p_costo_promedio_antes: number
          p_costo_promedio_despues: number
          p_costo_unitario: number
          p_descripcion: string
          p_documento_ref: string
          p_es_recosteo?: boolean
          p_fecha: string
          p_origen_id: string
          p_origen_tipo: string
          p_producto_id: string
          p_tipo: string
          p_valor_antes: number
          p_valor_despues: number
          p_valor_movimiento: number
        }
        Returns: string
      }
      _registrar_transferencia_inventario: {
        Args: {
          p_almacen_destino_id: string
          p_almacen_origen_id: string
          p_cantidad: number
          p_descripcion: string
          p_documento_id: string
          p_fecha: string
          p_origen_tipo: string
          p_producto_id: string
        }
        Returns: undefined
      }
      _resolver_impuesto: {
        Args: { p_impuesto_id: string; p_tasa: number }
        Returns: {
          activo: boolean
          codigo: string
          creado_en: string
          cuenta_id: string | null
          id: string
          nombre: string
          orden: number
          tarifa: number
          tipo: string
        }
        SetofOptions: {
          from: "*"
          to: "impuestos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _rnc_digito_valido: { Args: { p_valor: string }; Returns: boolean }
      _sumar_existencia: {
        Args: {
          p_almacen_id: string
          p_cantidad: number
          p_producto_id: string
        }
        Returns: undefined
      }
      _unidad_factor: {
        Args: { p_producto_id: string; p_unidad_id: string }
        Returns: number
      }
      _validar_movimientos_conciliacion: {
        Args: {
          p_conciliacion_id: string
          p_cuenta_id: string
          p_desde: string
          p_hasta: string
          p_lineas: string[]
        }
        Returns: undefined
      }
      _validar_pago_recurrente: { Args: { p: Json }; Returns: Json }
      actualizar_almacen: { Args: { p: Json; p_id: string }; Returns: string }
      actualizar_categoria_producto: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      actualizar_centro_costo: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      actualizar_clasificacion_dgii: { Args: { p: Json }; Returns: string }
      actualizar_contacto: { Args: { p: Json; p_id: string }; Returns: string }
      actualizar_cuenta: { Args: { p: Json }; Returns: string }
      actualizar_empresa: { Args: { p: Json }; Returns: undefined }
      actualizar_lista_precio: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      actualizar_numeracion: { Args: { p: Json }; Returns: string }
      actualizar_pago_recurrente: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      actualizar_producto: { Args: { p: Json; p_id: string }; Returns: string }
      actualizar_retencion: { Args: { p: Json }; Returns: undefined }
      actualizar_tipo_entrada_diario: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      actualizar_vendedor: { Args: { p: Json; p_id: string }; Returns: string }
      anular_conteo_inventario: { Args: { p_id: string }; Returns: string }
      anular_documento: {
        Args: { p_id: string; p_info?: Json; p_tipo: string }
        Returns: string
      }
      anular_transferencia_inventario: {
        Args: { p_id: string }
        Returns: string
      }
      aplicar_conteo_inventario: { Args: { p_id: string }; Returns: string }
      bancos_ingresos_gastos_mensual: {
        Args: { p_hasta?: string; p_meses?: number }
        Returns: {
          clave: string
          gastos: number
          ingresos: number
        }[]
      }
      bancos_movimientos_pagina: {
        Args: {
          p_cuenta_id: string
          p_desde?: string
          p_hasta?: string
          p_limit?: number
          p_offset?: number
        }
        Returns: {
          asiento_descripcion: string
          asiento_id: string
          asiento_numero: number
          contacto_id: string
          credito: number
          debito: number
          descripcion: string
          fecha: string
          linea_id: string
          numeracion_egreso: string
          numeracion_ingreso: string
          origen_id: string
          origen_tipo: string
          saldo_actual: number
          saldo_corte: number
          saldo_posterior: number
          tiene_movimientos: boolean
          total_entradas: number
          total_filas: number
          total_salidas: number
        }[]
      }
      borrar_adjunto: { Args: { p_id: string }; Returns: undefined }
      buscar_global: { Args: { p: Json }; Returns: Json }
      catalogo_saldos: {
        Args: { p_hasta?: string }
        Returns: {
          cuenta_codigo: string
          saldo: number
        }[]
      }
      cerrar_periodo: { Args: { p_periodo: string }; Returns: string }
      cerrar_resultados_anio: { Args: { p_anio: number }; Returns: string }
      conciliar_cuenta: { Args: { p: Json }; Returns: string }
      convertir_a_factura: { Args: { p: Json }; Returns: string }
      crear_activo_fijo: { Args: { p: Json }; Returns: string }
      crear_ajuste_inventario: { Args: { p: Json }; Returns: string }
      crear_almacen: { Args: { p: Json }; Returns: string }
      crear_asiento_manual: { Args: { p: Json }; Returns: string }
      crear_categoria_producto: { Args: { p: Json }; Returns: string }
      crear_centro_costo: { Args: { p: Json }; Returns: string }
      crear_contacto: { Args: { p: Json }; Returns: string }
      crear_conteo_inventario: { Args: { p: Json }; Returns: string }
      crear_cotizacion: { Args: { p: Json }; Returns: string }
      crear_cuenta: { Args: { p: Json }; Returns: string }
      crear_cuenta_banco: { Args: { p: Json }; Returns: string }
      crear_factura: { Args: { p: Json }; Returns: string }
      crear_factura_proveedor: { Args: { p: Json }; Returns: string }
      crear_factura_recurrente: { Args: { p: Json }; Returns: string }
      crear_gasto_menor: { Args: { p: Json }; Returns: string }
      crear_lista_precio: { Args: { p: Json }; Returns: string }
      crear_nota_credito_compra: { Args: { p: Json }; Returns: string }
      crear_nota_credito_venta: { Args: { p: Json }; Returns: string }
      crear_nota_debito_venta: { Args: { p: Json }; Returns: string }
      crear_numeracion: { Args: { p: Json }; Returns: string }
      crear_orden_compra: { Args: { p: Json }; Returns: string }
      crear_pago_recurrente: { Args: { p: Json }; Returns: string }
      crear_producto: { Args: { p: Json }; Returns: string }
      crear_remision: { Args: { p: Json }; Returns: string }
      crear_remision_desde_cotizacion: { Args: { p: Json }; Returns: string }
      crear_retencion: { Args: { p: Json }; Returns: string }
      crear_termino_pago: { Args: { p: Json }; Returns: string }
      crear_tipo_entrada_diario: { Args: { p: Json }; Returns: string }
      crear_transferencia_inventario: { Args: { p: Json }; Returns: string }
      crear_vendedor: { Args: { p: Json }; Returns: string }
      dashboard_resumen: {
        Args: { p_desde: string; p_hasta: string }
        Returns: Json
      }
      dashboard_top_ventas: {
        Args: { p_desde: string; p_hasta: string }
        Returns: Json
      }
      dashboard_widgets_flujo_gastos: {
        Args: { p_desde: string; p_hasta: string }
        Returns: Json
      }
      depreciar_activo: {
        Args: { p_activo_id: string; p_periodo?: string }
        Returns: string
      }
      descargar_adjunto: { Args: { p_id: string }; Returns: Json }
      editar_cotizacion: { Args: { p: Json }; Returns: string }
      editar_remision: { Args: { p: Json }; Returns: string }
      generar_factura_recurrente: {
        Args: { p_fecha?: string; p_recurrente_id: string }
        Returns: string
      }
      generar_pago_recurrente: { Args: { p_id: string }; Returns: string }
      guardar_borrador_conciliacion: { Args: { p: Json }; Returns: string }
      guardar_ecf_certificado: {
        Args: {
          p_activo?: boolean
          p_ambiente?: string
          p_cert_cifrado?: string
          p_cert_huella_sha256?: string
          p_cert_numero_serie?: string
          p_cert_pass_cifrada?: string
          p_cert_titular?: string
          p_cert_valido_hasta?: string
          p_dominio_base?: string
          p_razon_social: string
          p_rnc: string
        }
        Returns: Json
      }
      guardar_lineas_conteo: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      guardar_plantilla_impresion: { Args: { p: Json }; Returns: string }
      guardar_tasa_cambio: { Args: { p: Json }; Returns: string }
      inventario_torre_control_agregados: {
        Args: { p_fecha_corte: string; p_fecha_desde: string }
        Returns: Json
      }
      listar_perfiles: {
        Args: Record<PropertyKey, never>
        Returns: {
          correo: string
          creado_en: string
          nombre: string
          rol: string
          user_id: string
        }[]
      }
      listar_retenciones: {
        Args: Record<PropertyKey, never>
        Returns: {
          activa: boolean
          cuenta_anticipo_codigo: string
          cuenta_anticipo_id: string
          cuenta_anticipo_nombre: string
          cuenta_codigo: string
          cuenta_id: string
          cuenta_nombre: string
          id: string
          nombre: string
          porcentaje: number
          tipo: string
        }[]
      }
      listar_terminos_pago: {
        Args: Record<PropertyKey, never>
        Returns: {
          activo: boolean
          dias: number
          id: string
          nombre: string
        }[]
      }
      nomina_actualizar_concepto: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      nomina_actualizar_empleado: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      nomina_agregar_empleados: {
        Args: { p_empleado_ids: string[]; p_periodo_id: string }
        Returns: number
      }
      nomina_anular_pago_recibo: {
        Args: { p_recibo_id: string }
        Returns: string
      }
      nomina_anular_recibo: { Args: { p_recibo_id: string }; Returns: string }
      nomina_calcular_periodo: { Args: { p_periodo_id: string }; Returns: Json }
      nomina_calcular_recibo: { Args: { p_recibo_id: string }; Returns: string }
      nomina_cambiar_estado_empleado: {
        Args: { p_estado: string; p_fecha_fin?: string; p_id: string }
        Returns: string
      }
      nomina_contabilizar_periodo: {
        Args: { p_periodo_id: string }
        Returns: Json
      }
      nomina_contabilizar_recibo: {
        Args: { p_recibo_id: string }
        Returns: string
      }
      nomina_crear_concepto: { Args: { p: Json }; Returns: string }
      nomina_crear_empleado: { Args: { p: Json }; Returns: string }
      nomina_crear_periodo: { Args: { p: Json }; Returns: string }
      nomina_eliminar_novedad_recibo: {
        Args: { p_id: string }
        Returns: undefined
      }
      nomina_eliminar_novedad_recurrente: {
        Args: { p_id: string }
        Returns: undefined
      }
      nomina_guardar_config_empresa: { Args: { p: Json }; Returns: undefined }
      nomina_guardar_mapeo_contable: { Args: { p: Json }; Returns: number }
      nomina_guardar_novedad_recibo: { Args: { p: Json }; Returns: Json }
      nomina_guardar_novedad_recurrente: { Args: { p: Json }; Returns: string }
      nomina_guardar_parametros_rd: { Args: { p: Json }; Returns: undefined }
      nomina_pagar_periodo: { Args: { p: Json }; Returns: Json }
      nomina_pagar_recibo: { Args: { p: Json }; Returns: string }
      nomina_registrar_envio_colillas: { Args: { p: Json }; Returns: number }
      nomina_reporte_tss: {
        Args: { p_anio: number; p_mes: number }
        Returns: {
          afp_empleado: number
          afp_empleador: number
          anio: number
          base_afp: number
          base_infotep: number
          base_isr: number
          base_sfs: number
          base_srl: number
          clave_tss: string
          dias_trabajados: number
          empleado_id: string
          empleado_nombre: string
          identificacion: string
          infotep: number
          isr: number
          mes: number
          neto_pagar: number
          periodos: number
          salario_base: number
          sfs_empleado: number
          sfs_empleador: number
          srl: number
          total_deducciones: number
        }[]
      }
      nomina_resumen_periodo: {
        Args: { p_periodo_id: string }
        Returns: {
          asiento_codigo: string
          cargo: string
          colilla_enviada_en: string
          costo_total_empresa: number
          dias_trabajados: number
          empleado_id: string
          empleado_nombre: string
          estado: string
          fecha_pagado: string
          identificacion: string
          neto_pagar: number
          recibo_id: string
          salario_base: number
          segmento_contable: string
          total_aportes_empleador: number
          total_deducciones: number
          total_ingresos: number
          total_provisiones: number
        }[]
      }
      normalizar: { Args: { p_texto: string }; Returns: string }
      obtener_auditoria: { Args: { p: Json }; Returns: Json }
      obtener_ecf_secreto_firma: {
        Args: { p_rnc: string }
        Returns: {
          activo: boolean
          ambiente: string
          cert_cifrado: string
          cert_pass_cifrada: string
          razon_social: string
          rnc: string
        }[]
      }
      pos_abrir_turno: { Args: { p: Json }; Returns: Json }
      pos_actualizar_terminal: {
        Args: { p: Json; p_id: string }
        Returns: string
      }
      pos_buscar_por_codigo_barra: {
        Args: {
          p_almacen_id?: string
          p_codigo: string
          p_lista_precio_id?: string
        }
        Returns: {
          codigo: string
          disponible: number
          factor_base: number
          favorito_pos: boolean
          imagen_path: string
          itbis_tasa: number
          marca: string
          nombre: string
          precio: number
          producto_id: string
          referencia: string
          stock: number
          tipo: string
          unidad_id: string
          unidad_nombre: string
        }[]
      }
      pos_catalogo_productos: {
        Args: {
          p_almacen_id?: string
          p_busqueda?: string
          p_categoria_id?: string
          p_limit?: number
          p_lista_precio_id?: string
          p_offset?: number
          p_solo_favoritos?: boolean
        }
        Returns: {
          categoria_id: string
          disponible: number
          favorito_pos: boolean
          imagen_path: string
          itbis_tasa: number
          marca: string
          nombre: string
          precio: number
          producto_id: string
          referencia: string
          stock: number
          tipo: string
          unidad_medida: string
          unidades: Json
        }[]
      }
      pos_cerrar_turno: { Args: { p: Json }; Returns: Json }
      pos_completar_venta: { Args: { p: Json }; Returns: Json }
      pos_crear_cotizacion: { Args: { p: Json }; Returns: Json }
      pos_crear_devolucion: { Args: { p: Json }; Returns: Json }
      pos_crear_terminal: { Args: { p: Json }; Returns: string }
      pos_registrar_movimiento_turno: { Args: { p: Json }; Returns: Json }
      pos_resumen_turno: { Args: { p_turno_id: string }; Returns: Json }
      pos_sincronizar_operacion: { Args: { p: Json }; Returns: Json }
      reabrir_periodo: { Args: { p_periodo: string }; Returns: string }
      registrar_deposito: { Args: { p: Json }; Returns: string }
      registrar_pago_proveedor: { Args: { p: Json }; Returns: string }
      registrar_pago_proveedor_multi: {
        Args: { p_aplicaciones: Json; p_encabezado: Json }
        Returns: string
      }
      registrar_pago_recibido: { Args: { p: Json }; Returns: string }
      registrar_pago_recibido_multi: {
        Args: { p_aplicaciones: Json; p_encabezado: Json }
        Returns: string
      }
      registrar_saldos_iniciales: { Args: { p: Json }; Returns: string }
      reporte_balance_comprobacion: {
        Args: { p_desde: string; p_hasta: string }
        Returns: {
          creditos: number
          cuenta_codigo: string
          cuenta_nombre: string
          debitos: number
          saldo: number
          tipo: string
        }[]
      }
      reporte_cxc: {
        Args: { p_fecha: string }
        Returns: {
          contacto_id: string
          contacto_nombre: string
          dias_vencida: number
          factura_id: string
          fecha: string
          ncf: string
          numero: number
          pagado: number
          saldo: number
          total: number
          vencimiento: string
        }[]
      }
      reporte_estado_resultados: {
        Args: { p_desde: string; p_hasta: string }
        Returns: {
          cuenta_codigo: string
          cuenta_nombre: string
          monto: number
          tipo: string
        }[]
      }
      reporte_estado_resultados_centro: {
        Args: { p_centro_costo?: string; p_desde: string; p_hasta: string }
        Returns: {
          cuenta_codigo: string
          cuenta_nombre: string
          monto: number
          tipo: string
        }[]
      }
      reporte_kardex_producto: {
        Args: {
          p_almacen_id?: string
          p_desde?: string
          p_hasta?: string
          p_producto_id: string
        }
        Returns: {
          almacen_id: string
          almacen_nombre: string
          asiento_codigo: string
          asiento_id: string
          asiento_numero: number
          cantidad: number
          cantidad_antes: number
          cantidad_despues: number
          costo_promedio_antes: number
          costo_promedio_despues: number
          costo_unitario: number
          creado_en: string
          descripcion: string
          documento_ref: string
          es_recosteo: boolean
          fecha: string
          id: string
          origen_id: string
          origen_tipo: string
          producto_id: string
          producto_nombre: string
          referencia: string
          tipo: string
          valor_antes: number
          valor_despues: number
          valor_movimiento: number
        }[]
      }
      reporte_libro_diario: {
        Args: { p_desde: string; p_hasta: string }
        Returns: {
          asiento_descripcion: string
          asiento_numero: number
          credito: number
          cuenta_codigo: string
          cuenta_nombre: string
          debito: number
          fecha: string
          origen_tipo: string
        }[]
      }
      reporte_movimientos: {
        Args: {
          p_contacto?: string
          p_cuentas?: string[]
          p_desde: string
          p_hasta: string
          p_origenes?: string[]
        }
        Returns: {
          asiento_id: string
          asiento_numero: number
          contacto_id: string
          credito: number
          cuenta_codigo: string
          cuenta_id: string
          cuenta_naturaleza: string
          cuenta_nombre: string
          debito: number
          documento: string
          estado: string
          fecha: string
          origen_tipo: string
          tercero: string
        }[]
      }
      reporte_recosteos: {
        Args: { p_desde: string; p_hasta: string; p_producto_id?: string }
        Returns: {
          asiento_id: string
          asiento_numero: number
          cantidad_despues: number
          costo_promedio_antes: number
          costo_promedio_despues: number
          delta_cogs: number
          descripcion: string
          documento_ref: string
          fecha: string
          origen_id: string
          origen_tipo: string
          producto_id: string
          producto_nombre: string
          referencia: string
          valor_movimiento: number
        }[]
      }
      reporte_saldos_cuentas: {
        Args: {
          p_cierre_anual?: boolean
          p_cuentas?: string[]
          p_desde: string
          p_hasta: string
        }
        Returns: {
          creditos: number
          cuenta_codigo: string
          cuenta_id: string
          cuenta_naturaleza: string
          cuenta_nombre: string
          cuenta_tipo: string
          debitos: number
          padre_id: string
          saldo_inicial: number
        }[]
      }
      reporte_saldos_tercero: {
        Args: {
          p_contacto?: string
          p_cuentas?: string[]
          p_desde: string
          p_hasta: string
          p_incluir_cero?: boolean
        }
        Returns: {
          contacto_id: string
          creditos: number
          cuenta_codigo: string
          cuenta_id: string
          cuenta_naturaleza: string
          cuenta_nombre: string
          cuenta_tipo: string
          debitos: number
          saldo_inicial: number
          tercero: string
        }[]
      }
      reporte_salud_inventario: { Args: { p_fecha?: string }; Returns: Json }
      reporte_stock_bajo: {
        Args: { p_almacen_id?: string }
        Returns: {
          almacen_id: string
          cantidad: number
          faltante: number
          marca: string
          maximo: number
          minimo: number
          nombre: string
          producto_id: string
          referencia: string
          sugerido: number
          ubicacion: string
        }[]
      }
      reporte_valor_inventario_corte: {
        Args: { p_almacen_id?: string; p_fecha?: string }
        Returns: {
          activo: boolean
          cantidad: number
          costo_promedio: number
          descripcion: string
          nombre: string
          producto_id: string
          referencia: string
          valor_inventario: number
        }[]
      }
      rol_actual: { Args: Record<PropertyKey, never>; Returns: string }
      saldos_caja_banco: {
        Args: { p_fecha?: string }
        Returns: {
          codigo: string
          cuenta_id: string
          nombre: string
          saldo: number
        }[]
      }
      subir_adjunto: { Args: { p: Json }; Returns: string }
      transferir_entre_cuentas: { Args: { p: Json }; Returns: string }
      verificar_integridad_saldos: {
        Args: Record<PropertyKey, never>
        Returns: {
          alcance: string
          creditos_precalculados: number
          creditos_reales: number
          cuenta_id: string
          debitos_precalculados: number
          debitos_reales: number
          es_transferencia: boolean
          mes: string
          movimientos_precalculados: number
          movimientos_reales: number
        }[]
      }
      vincular_orden_compra: {
        Args: { p_factura_proveedor_id: string; p_orden_id: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
