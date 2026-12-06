# ARES SYSTEM — DJ LATINO | Integración Firebase
Versión candidata a producción, derivada de V9. No contiene cuentas de demostración ni una base local de pedidos.

## Configuración
1. La configuración de lumion-app ya está incorporada en js/firebase-config.js. No la dupliques. Los datos se guardan bajo djLatino. Si el proyecto tiene otras aplicaciones, conserva sus reglas y añade solamente el nodo djLatino; no reemplaces sus reglas existentes. No se migran datos anteriores automáticamente.
2. Activa Authentication > Email/Password. Crea Realtime Database en modo bloqueado. Publica `database.rules.json` en Rules solo si la base es exclusiva; si es compartida, integra el nodo djLatino en las reglas existentes y revisa que no haya permisos amplios heredados.
3. Crea el usuario administrador en Authentication. Copia su UID y crea manualmente `djLatino/admins/UID` con valor booleano `true` en Realtime Database. Nunca concedas este permiso a clientes.
4. Ejecuta `npx firebase-tools login`, `npx firebase-tools use --add` y `npx firebase-tools deploy --only hosting` (no sobrescribas reglas compartidas) desde esta carpeta. Alternativamente publica en un hosting HTTPS y configura el dominio autorizado en Authentication.
5. Abre /admin/ e inicia sesión con el usuario creado. Configura Pix real, publica eventos y personaliza la web. Registra un cliente diferente para probar.

## Pruebas obligatorias antes de vender
- Registro, recuperación de contraseña, dos compras de la misma cuenta, acceso desde otro dispositivo, aislamiento entre dos clientes.
- Comprobante, rechazo, nuevo comprobante, aprobación, QR y doble validación concurrente.
- Publicación de diseño, álbumes, imágenes y redes desde otro dispositivo.
- Verificar reglas con Firebase Emulator y revisar límites, privacidad, retención de comprobantes y presupuesto.

## Límites
Pix es transferencia manual: verifica el ingreso bancario antes de aprobar. Las notificaciones se guardan en la cuenta; no se envía correo transaccional de compra (requiere backend y proveedor de correo). Firebase Auth sí ofrece recuperación por correo. La comprobación de capacidad es del lado administrativo y no es atómica entre pedidos distintos; no usar para ventas concurrentes sin backend de inventario. Las reglas y la integración no se han probado contra un proyecto Firebase real. Las imágenes Base64 consumen cuota de RTDB; limita tamaño y cantidad. No se migran datos ficticios de V9. No se garantiza disponibilidad ni seguridad de producción sin pruebas y revisión.
