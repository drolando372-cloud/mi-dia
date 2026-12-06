# Mi Día

Centro de control personal: bloques de tiempo, bandeja de entrada, rutinas y fechas especiales.

## Obtener la APK desde Termux
Descarga `MiDia-proyecto.zip` en el teléfono y ejecuta:

    pkg install -y unzip && unzip -o "$(ls -t ~/storage/downloads/MiDia-proyecto*.zip | head -1)" -d ~ && bash ~/mi-dia/subir.sh

La APK queda en Descargas como `MiDia.apk`. Para actualizar, descarga el zip nuevo y repite el comando.

## Firma
La llave de firma no está en el repositorio. `subir.sh` la crea una vez en `~/midia-llave/` de tu Termux
y la guarda como secreto de GitHub (`KEYSTORE_B64`, `KEYSTORE_PASS`). Así todas las versiones se
instalan encima de la anterior. Guarda `~/midia-llave/` en otro lugar: si la pierdes, tendrás que
desinstalar la app para instalar una nueva.

## Uso
- `+` flotante: captura rápida a la bandeja de entrada.
- `≡` en un bloque: arrastrar a otra hora. Borde inferior: cambiar la duración.
- Si hay choques, "Ajustar el resto" mueve solo las tareas, no los eventos ni las rutinas.

## Aún no incluido
Clima, rutinas "después de X evento", arrastrar entre días en la vista semanal,
gesto de deslizar para completar y sincronización en la nube.

## Alarmas
- Las alarmas (activas por defecto) suenan aunque el teléfono esté en silencio, vibran y ocupan toda la pantalla.
- Cada alarma se puede apagar en su formulario con la casilla "Alarma".
- Tono: **Ajustes > Tono**. "Probar alarma" la dispara en 5 segundos.
- Si no suena: en Ajustes del teléfono, desactiva la optimización de batería para Mi Día y permite alarmas exactas.
