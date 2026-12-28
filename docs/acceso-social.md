# Entrar con Google, Facebook, Spotify o un código por correo

El código está listo y apagado: sin las variables de abajo la pantalla de acceso muestra
sólo correo y contraseña. Activar primero en Supabase y después en el build.

## 1. Supabase (proyecto «Vibe Music»)

- **Authentication → URL Configuration → Redirect URLs:** agregar `https://<dominio>/acceso`,
  exacta y sin comodines.
- **Authentication → Email Templates → Magic Link:** pegar `supabase/templates/magic-link.html`
  y en **Confirm signup** `supabase/templates/confirmation.html`. Ambas llevan `{{ .Token }}`;
  sin él, el correo llega sin código.
- **Authentication → Providers:** habilitar cada red con su Client ID y Client Secret. El
  secreto lo pega el titular; no pasa por chats ni por Git.

## 2. Google (cuenta `vibemusicprofile@gmail.com`)

Google Cloud Console → proyecto «Vibe» → Google Auth Platform:

1. Marca: nombre **Vibe**, correo de soporte, dominio y enlaces a `/legal/privacidad` y
   `/legal/terminos`.
2. Público: externo. Alcances: sólo `openid`, `email` y `profile`; no requieren revisión.
3. Cliente **Aplicación web**. Origen autorizado: `https://<dominio>`. URI de redirección:
   `https://<ref-del-proyecto>.supabase.co/auth/v1/callback`.

Facebook y Spotify usan esa misma URI. Spotify, en modo desarrollo, sólo deja entrar a
cuentas anotadas a mano: no activarlo al público hasta tener la extensión de cuota.

## 3. Build

```
NEXT_PUBLIC_AUTH_PROVIDERS=google
NEXT_PUBLIC_AUTH_EMAIL_CODE=true
```

## Qué pasa al entrar

`/acceso` canjea el código, comprueba la sesión y, si la cuenta es nueva, pide aceptar los
términos y declarar la mayoría de edad (`accept_legal_terms`, migración `0077`). Sin esa
constancia la base impide crear el perfil, igual que en el registro con contraseña.

La migración `0077` va **antes** que el cliente que la usa.
