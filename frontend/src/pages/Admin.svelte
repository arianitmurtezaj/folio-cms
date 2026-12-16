<script>
  import { onMount } from "svelte";
  import { navigate } from "svelte-routing";

  export let showToast;
  export let onUserChange;

  let user = null;
  let checking = true;
  let loading = false;
  let loggingOut = false;
  let pageError = "";
  let errorMessage = "";
  let title = "";
  let description = "";
  let projects = [];
  let published = false;

  onMount(async () => {
    try {
      const response = await fetch("/api/auth/me");

      if (response.status === 401 || response.status === 403) {
        onUserChange(null);
        navigate("/login", { replace: true });
        return;
      }

      if (!response.ok) throw new Error("Administrationen kunne ikke indlæses.");
      user = await response.json();
      onUserChange(user);

      const projectsResponse = await fetch("/api/admin/projects");
      if (!projectsResponse.ok) throw new Error("Projekterne kunne ikke hentes.");
      projects = await projectsResponse.json();
    } catch (error) {
      pageError = error.message;
    } finally {
      checking = false;
    }
  });

  async function createProject() {
    loading = true;
    errorMessage = "";

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description, published }),
      });

      if (response.status === 401 || response.status === 403) {
        onUserChange(null);
        showToast("Din adgang er udløbet. Log ind igen.", "error");
        navigate("/login", { replace: true });
        return;
      }

      const result = await response.json();
      if (!response.ok)
        throw new Error("Projektet kunne ikke oprettes. Kontrollér felterne.");

      projects = [...projects, result];
      published = false;
      title = "";
      description = "";

      showToast("Projekt oprettet.");
    } catch (error) {
      errorMessage = error.message;
      showToast("Projektet kunne ikke oprettes.", "error");
    } finally {
      loading = false;
    }
  }

  async function logout() {
    loggingOut = true;

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok && response.status !== 401) throw new Error("Logout mislykkedes.");

      onUserChange(null);
      showToast("Du er logget ud.");
      navigate("/login", { replace: true });
    } catch (error) {
      showToast("Du kunne ikke logges ud. Prøv igen.", "error");
    } finally {
      loggingOut = false;
    }
  }
</script>

{#if checking}
  <section class="page-section">
    <p class="empty-state" role="status">Kontrollerer adgang …</p>
  </section>
{:else if pageError}
  <section class="page-section">
    <p class="form-error" role="alert">{pageError}</p>
  </section>
{:else if user}
  <section class="page-section admin-section">
    <div class="admin-heading">
      <div>
        <p class="eyebrow">ADMINISTRATOR</p>
        <h1>Administration</h1>
        <p class="intro">Opret projekter og se projektoversigten.</p>
      </div>
      <button class="button secondary" on:click={logout} disabled={loggingOut}>
        {loggingOut ? "Logger ud …" : "Log ud"}
      </button>
    </div>

    <div class="account-strip">
      <span class="account-avatar" aria-hidden="true">A</span>
      <div>
        <span class="small-label">LOGGET IND SOM</span>
        <p>{user.email}</p>
      </div>
      <span class="role-badge">Administrator</span>
    </div>

    <div class="admin-grid">
      <div class="panel create-panel">
        <p class="eyebrow">PROJEKTER</p>
        <h2>Nyt projekt</h2>
        <p class="panel-description">Giv projektet et navn og en kort beskrivelse.</p>
        <form on:submit|preventDefault={createProject}>
          <label for="project-title">
            Projekttitel <span class="required-label">Påkrævet</span>
          </label>
          <input
            id="project-title"
            bind:value={title}
            placeholder="Projektnavn"
            required
            disabled={loading}
          />
          <label for="project-description">
            Beskrivelse <span class="optional-label">Valgfri</span>
          </label>
          <textarea
            id="project-description"
            bind:value={description}
            placeholder="Kort beskrivelse af projektet"
            rows="4"
            disabled={loading}></textarea>
          <label>Publiceret <input type="checkbox" bind:checked={published} /></label>
          {#if errorMessage}<p class="form-error" role="alert">{errorMessage}</p>{/if}
          <button class="button primary" type="submit" disabled={loading}>
            {loading ? "Opretter …" : "Opret projekt"}
          </button>
        </form>
      </div>

      <aside class="collection-panel" aria-label="Projektoversigt">
        <div class="section-heading">
          <h2>Projektoversigt</h2>
          <span class="count-label">
            {projects.length}
            {projects.length === 1 ? "projekt" : "projekter"}
          </span>
        </div>
        <div class="compact-projects">
          {#each projects as project (project.id)}
            <article class="compact-project">
              <span class="compact-icon" aria-hidden="true">&lt;/&gt;</span>
              <div>
                <h3>{project.title} {project.published ? "" : "(Kladde)"}</h3>
                <p>{project.description || "Ingen beskrivelse"}</p>
              </div>
            </article>
          {/each}
        </div>
      </aside>
    </div>
  </section>
{/if}
