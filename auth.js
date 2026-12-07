(() => {
  "use strict";
  const config = window.NATAL_SUPABASE_CONFIG;
  const root = document.createElement("section");
  root.id = "natal-auth-gate";
  root.className = "natal-auth-gate";
  root.setAttribute("aria-live", "polite");
  root.innerHTML = `
    <div class="natal-auth-card">
      <p class="natal-auth-eyebrow">✦ ACESSO EXCLUSIVO ✦</p>
      <h1>Como Preparar o <span>Melhor Natal</span> de Sempre</h1>
      <p class="natal-auth-intro">Cria a tua conta ou entra para verificar o estado do teu acesso.</p>
      <div class="natal-auth-tabs">
        <button type="button" data-mode="login" class="active">Entrar</button>
        <button type="button" data-mode="signup">Criar conta</button>
      </div>
      <form id="natal-auth-form">
        <label for="natal-auth-email">E-mail</label>
        <input id="natal-auth-email" type="email" autocomplete="email" required placeholder="teuemail@exemplo.com">
        <label for="natal-auth-password">Palavra-passe</label>
        <input id="natal-auth-password" type="password" autocomplete="current-password" minlength="8" required placeholder="Mínimo de 8 caracteres">
        <button id="natal-auth-submit" class="natal-auth-submit" type="submit">Entrar</button>
      </form>
      <button type="button" id="natal-auth-reset" class="natal-auth-reset">Esqueci-me da palavra-passe</button>
      <p id="natal-auth-message" class="natal-auth-message" role="status"></p>
      <div id="natal-access-status" class="natal-access-status" hidden></div>
      <button type="button" id="natal-auth-logout" class="natal-auth-logout" hidden>Terminar sessão</button>
      <p class="natal-auth-footnote">O acesso pago será activado automaticamente depois da confirmação do pagamento.</p>
    </div>`;
  document.body.prepend(root);
  document.body.classList.add("natal-auth-pending");

  const form = root.querySelector("#natal-auth-form");
  const emailInput = root.querySelector("#natal-auth-email");
  const passwordInput = root.querySelector("#natal-auth-password");
  const submit = root.querySelector("#natal-auth-submit");
  const message = root.querySelector("#natal-auth-message");
  const statusBox = root.querySelector("#natal-access-status");
  const resetButton = root.querySelector("#natal-auth-reset");
  const logoutButton = root.querySelector("#natal-auth-logout");
  const tabs = Array.from(root.querySelectorAll("[data-mode]"));
  let mode = "login";
  let client = null;

  function say(text, type) {
    message.textContent = text || "";
    message.dataset.type = type || "info";
  }
  function setMode(next) {
    mode = next;
    tabs.forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
    submit.textContent = mode === "login" ? "Entrar" : "Criar conta";
    passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
    resetButton.hidden = mode !== "login";
    say("");
  }
  tabs.forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));

  function showAccessState(email, hasAccess, expired) {
    document.body.classList.remove("natal-auth-pending");
    if (hasAccess) {
      document.body.classList.add("natal-access-granted");
      return;
    }
    document.body.classList.remove("natal-access-granted");
    form.hidden = true;
    tabs.forEach(button => button.hidden = true);
    resetButton.hidden = true;
    statusBox.hidden = false;
    logoutButton.hidden = false;
    statusBox.replaceChildren();
    const heading = document.createElement("strong");
    heading.textContent = expired ? "O teu acesso expirou." : "Conta criada, mas sem acesso activo.";
    const detail = document.createElement("p");
    detail.textContent = expired
      ? "O período de acesso terminou. Contacta o suporte para informações sobre uma nova compra."
      : "A tua conta está autenticada. Conclui a compra para desbloquear o conteúdo.";
    const account = document.createElement("p");
    account.textContent = "Conta: " + email;
    statusBox.append(heading, detail, account);
    say("Ainda não foi encontrado um pagamento confirmado nesta conta.", "info");
  }

  async function checkAccess(session) {
    const { data, error } = await client.from("natal_access")
      .select("status, expires_at")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error) {
      document.body.classList.remove("natal-auth-pending");
      form.hidden = true;
      tabs.forEach(button => button.hidden = true);
      resetButton.hidden = true;
      statusBox.hidden = false;
      logoutButton.hidden = false;
      statusBox.textContent = "A autenticação funcionou, mas a tabela de acessos ainda não está configurada. Executa o ficheiro supabase/schema.sql no Supabase SQL Editor.";
      say("Configuração da base de dados pendente.", "error");
      return;
    }
    const expiry = data && data.expires_at ? new Date(data.expires_at) : null;
    const active = Boolean(data && data.status === "active" && expiry && expiry.getTime() > Date.now());
    showAccessState(session.user.email || "Conta autenticada", active, Boolean(expiry && expiry.getTime() <= Date.now()));
  }

  async function handleSession(session) {
    if (!session) {
      document.body.classList.remove("natal-access-granted", "natal-auth-pending");
      form.hidden = false;
      tabs.forEach(button => button.hidden = false);
      statusBox.hidden = true;
      logoutButton.hidden = true;
      say("Entra na tua conta para continuar.", "info");
      return;
    }
    await checkAccess(session);
  }

  if (!config || !config.url || !config.publishableKey || !window.supabase) {
    document.body.classList.remove("natal-auth-pending");
    say("Não foi possível carregar a ligação ao Supabase. Verifica a configuração e a ligação à internet.", "error");
    return;
  }

  client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    submit.disabled = true;
    say(mode === "login" ? "A entrar..." : "A criar a conta...", "info");
    try {
      const result = mode === "login"
        ? await client.auth.signInWithPassword({ email, password })
        : await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        say("Conta criada. Confirma o endereço de e-mail através da mensagem enviada pelo Supabase e depois entra.", "success");
      } else if (result.data.session) {
        await handleSession(result.data.session);
      } else {
        say("Pedido concluído. Verifica o teu e-mail para confirmar a conta.", "success");
      }
    } catch (error) {
      say(error.message || "Ocorreu um erro. Tenta novamente.", "error");
    } finally {
      submit.disabled = false;
    }
  });

  resetButton.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    if (!email) {
      say("Escreve primeiro o teu e-mail para receberes o link de recuperação.", "error");
      emailInput.focus();
      return;
    }
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (error) throw error;
      say("Se o endereço estiver registado, receberás uma mensagem com instruções de recuperação.", "success");
    } catch (error) {
      say(error.message || "Não foi possível enviar o e-mail.", "error");
    }
  });

  logoutButton.addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) say(error.message, "error");
    else window.location.reload();
  });

  client.auth.onAuthStateChange((_event, session) => {
    Promise.resolve().then(() => handleSession(session));
  });
  client.auth.getSession().then(({ data, error }) => {
    if (error) say(error.message, "error");
    handleSession(data && data.session);
  });
})();
