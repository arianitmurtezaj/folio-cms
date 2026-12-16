<script>
  import { onMount } from "svelte";
  import { navigate } from "svelte-routing";

  import ProjectForm from "../components/ProjectForm.svelte";
  import ProjectCard from "../components/ProjectCard.svelte";

  export let showToast;
  export let onUserChange;

  let user = null;
  let projects = [];
  let editing = null;
  let originalOrder = null;
  let draggedIndex = null;

  let checking = true;
  let loading = false;
  let pageError = "";
  let errorMessage = "";

  // Alle kald fra administrationen kræver en gyldig session.
  async function adminRequest(path, method = "GET", data) {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (response.status === 401 || response.status === 403) {
      onUserChange(null);
      navigate("/login", { replace: true });
      throw new Error("Log ind igen.");
    }

    if (response.status === 204) return;
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  onMount(async () => {
    try {
      user = await adminRequest("/api/auth/me");
      onUserChange(user);
      projects = await adminRequest("/api/admin/projects");
    } catch (error) {
      pageError = error.message;
    } finally {
      checking = false;
    }
  });

  function setEditing(project) {
    errorMessage = "";
    editing = project;
  }

  async function saveProject(fields) {
    loading = true;
    errorMessage = "";
    try {
      if (editing.id) {
        const updated = await adminRequest("/api/projects/" + editing.id, "PATCH", fields);
        projects = projects.map(project => project.id === updated.id ? updated : project);
      } else {
        const created = await adminRequest("/api/projects", "POST", fields);
        projects = [...projects, created];
      }
      editing = null;
      showToast(fields.published ? "Projekt publiceret." : "Kladde gemt.");
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }

  async function deleteProject(project) {
    if (!confirm("Slet " + project.title + "? Det kan ikke fortrydes.")) return;

    loading = true;
    errorMessage = "";
    try {
      await adminRequest("/api/projects/" + project.id, "DELETE");
      projects = projects.filter(item => item.id !== project.id);
      showToast("Projekt slettet.");
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }

  // Pilene og træk og slip bruger samme funktion.
  function moveProject(from, to) {
    if (loading || from === null || from === to) return;
    if (to < 0 || to >= projects.length) return;

    // Behold den oprindelige liste til Fortryd. Flyt kun i en kopi.
    if (!originalOrder) originalOrder = projects;
    const newOrder = [...projects];
    const project = newOrder[from];
    newOrder.splice(from, 1);
    newOrder.splice(to, 0, project);
    projects = newOrder;
  }

  function dropProject(index) {
    moveProject(draggedIndex, index);
    draggedIndex = null;
  }

  function cancelOrder() {
    projects = originalOrder;
    originalOrder = null;
    errorMessage = "";
  }

  async function saveOrder() {
    loading = true;
    errorMessage = "";
    try {
      const ids = projects.map(project => project.id);
      await adminRequest("/api/admin/projects/order", "PATCH", { ids });
      originalOrder = null;
      showToast("Rækkefølge gemt.");
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }

  async function logout() {
    loading = true;
    try {
      await adminRequest("/api/auth/logout", "POST");
      onUserChange(null);
      showToast("Du er logget ud.");
      navigate("/login", { replace: true });
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      loading = false;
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
      <button class="button secondary" on:click={logout} disabled={loading}>
        Log ud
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
        onCancel={() => setEditing(null)} />
    {:else}
      {#if errorMessage}<p class="form-error" role="alert">{errorMessage}</p>{/if}
      <div class="section-heading">
        <h2>Projekter ({projects.length})</h2>
        {#if originalOrder}
          <div class="actions">
            <button class="button secondary" disabled={loading} on:click={cancelOrder}>Fortryd</button>
            <button class="button primary" disabled={loading} on:click={saveOrder}>Gem rækkefølge</button>
          </div>
        {:else}
          <button class="button primary" disabled={loading} on:click={() => setEditing({})}>+ Nyt projekt</button>
        {/if}
      </div>
      {#if projects.length > 1}
        <p class="panel-description">Træk kortene på plads, eller brug pilene. Gem rækkefølgen, når du er klar.</p>
      {/if}
      <div class="project-grid" role="list">
        {#each projects as project, index (project.id)}
          <div
            role="listitem"
            draggable={projects.length > 1 && !loading}
            class:dragging={draggedIndex === index}
            on:dragstart={() => draggedIndex = index}
            on:dragover|preventDefault
            on:drop|preventDefault={() => dropProject(index)}
            on:dragend={() => draggedIndex = null}
          >
            <article class="project-card">
              <ProjectCard {project} admin />
              <div class="actions">
                <button
                  class="button secondary"
                  disabled={loading || originalOrder !== null}
                  on:click={() => setEditing(project)}
                >Rediger</button>
                <button
                  class="button secondary danger"
                  disabled={loading || originalOrder !== null}
                  on:click={() => deleteProject(project)}
                >Slet</button>
                {#if projects.length > 1}
                  <button
                    class="arrow"
                    aria-label="Flyt tidligere"
                    disabled={loading || index === 0}
                    on:click={() => moveProject(index, index - 1)}
                  >↑</button>
                  <button
                    class="arrow"
                    aria-label="Flyt senere"
                    disabled={loading || index === projects.length - 1}
                    on:click={() => moveProject(index, index + 1)}
                  >↓</button>
                {/if}
              </div>
            </article>
          </div>
        {:else}
          <p>Opret dit første projekt med knappen ovenfor.</p>
        {/each}
      </div>
    {/if}
  </section>
{/if}
