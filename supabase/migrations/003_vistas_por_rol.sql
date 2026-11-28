-- Torre Aurora BMS - vistas por rol (Sprint 3)
-- Ejecutar completo en Supabase > SQL Editor, después de 001 y 002.

-- 1. El inquilino ve solo su piso: el admin se lo asigna en Usuarios
alter table public.perfiles add column if not exists piso smallint
  check (piso between 1 and 5);

-- 2. Credenciales y accesos: solo los leen los roles que trabajan con ellos.
--    Antes cualquier usuario con sesión podía leerlos desde la API.
drop policy if exists "credenciales: leer" on public.credenciales;
create policy "credenciales: leer" on public.credenciales for select to authenticated
  using (public.mi_rol() in ('admin','operador','recepcion'));

drop policy if exists "credencial_zonas: leer" on public.credencial_zonas;
create policy "credencial_zonas: leer" on public.credencial_zonas for select to authenticated
  using (public.mi_rol() in ('admin','operador','recepcion'));

drop policy if exists "accesos: leer" on public.accesos;
create policy "accesos: leer" on public.accesos for select to authenticated
  using (public.mi_rol() in ('admin','operador','recepcion'));

-- Comprobación: debe mostrar la columna piso
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'perfiles' and column_name = 'piso';
