<script>
  import { navigate } from "svelte-routing";

  export let showToast;
  export let onUserChange;

  let email = "";
  let password = "";
  let loading = false;
  let errorMessage = "";

  async function login() {
    loading = true;
    errorMessage = "";

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error("For mange loginforsøg. Prøv igen senere.");
        }
        throw new Error("Login mislykkedes. Kontrollér email og adgangskode.");
      }

      password = "";
      onUserChange(result);
      showToast("Du er logget ind.");
      navigate("/admin");
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }
</script>

<section class="login-section">
  <div class="login-context">
    <p class="eyebrow">FOLIOCMS / ADMINISTRATION</p>
    <h1>Administrator-<br /><span class="accent-text">login</span></h1>
    <p class="intro">Log ind for at administrere projekter.</p>
  </div>

  <div class="panel login-panel">
    <span class="small-label">KUN FOR ADMINISTRATOR</span>
    <h2>Log ind</h2>
    <p class="panel-description">Brug din administrator-email og adgangskode.</p>

    <form on:submit|preventDefault={login}>
      <label for="email">Email</label>
      <input
        id="email"
        type="email"
        bind:value={email}
        autocomplete="username"
        placeholder="din@email.dk"
        required
        disabled={loading}
      />

      <label for="password">Adgangskode</label>
      <input
        id="password"
        type="password"
        bind:value={password}
        autocomplete="current-password"
        placeholder="Din adgangskode"
        required
        disabled={loading}
      />

      {#if errorMessage}<p class="form-error" role="alert">{errorMessage}</p>{/if}

      <button class="button primary full-width" type="submit" disabled={loading}>
        {loading ? "Logger ind …" : "Log ind"}
      </button>
    </form>
    <p class="login-footnote">Kun administratoren har adgang.</p>
  </div>
</section>
