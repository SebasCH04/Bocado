# Bocado

Bocado es un diario gastronómico instalable desde Safari en el iPhone. Registra lo que comiste en cada restaurante con fotos, notas y calificaciones de 1 a 5 estrellas, y consulta tu historial sin conexión.

## En iPhone

1. Abre Bocado en Safari desde el enlace de GitHub Pages.
2. Toca **Compartir → Agregar a inicio**, activa **Abrir como app web** y confirma.
3. Abre el ícono de Bocado con internet hasta ver **Listo para usar sin conexión**. El estado también aparece en **Ajustes**.

Luego puedes abrir Bocado desde el ícono, registrar visitas y buscar incluso en modo avión. En **Tu experiencia**, usa **Agregar platillo** para guardar varios en la misma visita. Cada platillo tiene sus propias estrellas, comentario y foto. Las fotos de la galería deben estar descargadas en el dispositivo para elegirlas sin conexión.

El diario se guarda en el almacenamiento local del navegador para esa instalación. En **Ajustes → Preparar copia → Guardar en Archivos** puedes exportar un ZIP con tus visitas y fotos. Al restaurar una copia válida, Bocado pide confirmación antes de reemplazar el diario del dispositivo.

## Desarrollo desde Windows

Requiere Node.js 20.19+ o 22.12+.

```powershell
npm.cmd ci
npm.cmd run dev
```

Para probar la compilación junto con el modo sin conexión:

```powershell
npm.cmd run build
npm.cmd run preview
```

El servidor de desarrollo no registra el service worker. La vista previa de producción y GitHub Pages sí lo registran.

## GitHub Pages

El plan GitHub Free habilita Pages en repositorios públicos. En **Settings → Pages → Build and deployment**, elige **GitHub Actions** como origen. El flujo **Publicar Bocado** compila y publica al actualizar `main`. Usa el enlace de Pages como dirección estable, ya que el diario queda vinculado al sitio donde se creó.

## Prueba en el iPhone

- Instala Bocado, confirma que está listo para usar sin conexión y registra dos visitas al mismo lugar.
- Apaga la computadora, activa el modo avión y cierra y vuelve a abrir Bocado desde el ícono. Crea una visita con la cámara, busca el lugar sin tildes y confirma que las visitas anteriores siguen visibles.
- Exporta una copia a Archivos. Restáurala en otra instalación y comprueba que se conservan las fotos y estrellas. Verifica también que un ZIP ajeno al diario deje los datos intactos.
- Después de una actualización, confirma que las visitas y fotos del dispositivo siguen disponibles.
