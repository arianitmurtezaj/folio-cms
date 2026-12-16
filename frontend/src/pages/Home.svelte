<script>
  import { onMount } from "svelte";
  import { Link } from "svelte-routing";
  import { watchProjects } from "../socket.js";

  import ProjectCard from "../components/ProjectCard.svelte";

  let projects = [];
  let loading = true;
  let errorMessage = "";

  async function loadProjects() {
    try {
      const response = await fetch("/api/projects");
      if (!response.ok) throw new Error("Projekterne kunne ikke hentes.");
      projects = await response.json();
      errorMessage = "";
    } catch (error) {
      errorMessage = error.message;
    } finally {
      loading = false;
    }
  }

  onMount(() => watchProjects(loadProjects));
</script>

<section class="page-section">
  <div class="page-heading">
    <p class="eyebrow">PERSONLIGT PORTFOLIO</p>
    <h1>Mine <span class="accent-text">projekter.</span></h1>
    <p class="intro">Projekter inden for webudvikling.</p>
  </div>

  <div class="section-heading">
    <h2>Projektoversigt</h2>
    {#if !loading && !errorMessage}<span class="count-label">
        {projects.length} i samlingen
      </span>{/if}
  </div>

  {#if loading}
    <p class="empty-state" role="status">Henter projekter …</p>
  {:else if errorMessage}
    <p class="form-error" role="alert">{errorMessage}</p>
  {:else if projects.length === 0}
    <p class="empty-state">Der er endnu ingen projekter i samlingen.</p>
  {:else}
    <div class="project-grid">
      {#each projects as project (project.id)}
        <article class="project-card">
          <ProjectCard {project} />
          <Link class="details-link" to={"/projects/" + project.id}>Se projekt →</Link>
        </article>
      {/each}
    </div>
  {/if}
</section>
