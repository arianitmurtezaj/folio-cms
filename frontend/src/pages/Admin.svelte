<script>
  import { onMount } from "svelte";
  import { navigate } from "svelte-routing";

  import ProjectForm from "../components/ProjectForm.svelte";
  import ProjectCard from "../components/ProjectCard.svelte";

  export let showToast;
  export let onUserChange;

  let user = null;
  let checking = true;
  let loading = false;
  let loggingOut = false;
  let pageError = "";
  let errorMessage = "";
  let editing = null;
  let projects = [];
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

  async function changeProject(method, id, fields) {
    loading = true;
    errorMessage = "";
    try {
      const path = id ? "/api/projects/" + id : "/api/projects";
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (response.status === 401 || response.status === 403) {
        onUserChange(null);
        showToast("Log ind igen.", "error");
        navigate("/login", { replace: true });
        return;
      }
      if (!response.ok) throw new Error((await response.json()).error);
      if (method === "DELETE") {
        projects = projects.filter(project => project.id !== id);
        showToast("Projekt slettet.");
      } else {
        const saved = await response.json();
        if (id) projects = projects.map(project => project.id === id ? saved : project);
        else projects = [...projects, saved];
        editing = null;
        showToast(saved.published ? "Projekt publiceret." : "Kladde gemt.");
      }
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }

  function saveProject(fields) {
    return changeProject(editing.id ? "PATCH" : "POST", editing.id, fields);
  }

  function deleteProject(project) {
    if (confirm("Slet " + project.title + "? Det kan ikke fortrydes.")) {
      changeProject("DELETE", project.id);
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

    {#if editing}
      <ProjectForm project={editing} onSave={saveProject} busy={loading} {errorMessage}
        onCancel={() => { editing = null; errorMessage = ""; }} />
    {:else}
      {#if errorMessage}<p class="form-error" role="alert">{errorMessage}</p>{/if}
      <div class="section-heading">
        <h2>Projekter ({projects.length})</h2>
          <button class="button primary" disabled={loading} on:click={() => editing = {}}>+ Nyt projekt</button>
      </div>
      <div class="project-grid">
        {#each projects as project (project.id)}
            <ProjectCard {project} admin>
              <div class="actions">
                <button class="button secondary" disabled={loading} on:click={() => editing = project}>Rediger</button>
                <button class="button secondary danger" disabled={loading} on:click={() => deleteProject(project)}>Slet</button>
              </div>
            </ProjectCard>
        {:else}
          <p>Opret dit første projekt med knappen ovenfor.</p>
        {/each}
      </div>
    {/if}
  </section>
{/if}
