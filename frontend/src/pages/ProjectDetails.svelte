<script>
  import { onMount } from "svelte";
  import { watchProjects } from "../socket.js";
  import { Link } from "svelte-routing";
  export let id;
  let project;
  let message = "Henter projekt …";

  async function loadProject() {
    try {
      const response = await fetch("/api/projects/" + id);
      if (!response.ok) throw new Error("Projektet er ikke tilgængeligt.");
      project = await response.json();
    } catch (error) {
      project = null;
      message = error.message;
    }
  }

  onMount(() => watchProjects(loadProject));
</script>

<section class="page-section project-details">
  <Link to="/">← Tilbage til projekter</Link>
  {#if project}
    <p class="eyebrow">{project.language || "Projekt"}</p>
    <h1>{project.title}</h1>
    {#if project.image_url}
      {#key project.image_url}
        <img src={project.image_url} alt={project.title} referrerpolicy="no-referrer"
          on:error={(event) => event.currentTarget.hidden = true} />
      {/key}
    {/if}
    <p class="description">{project.description}</p>
    <div class="actions">
      {#if project.repository_url}
        <a class="button primary" href={project.repository_url} target="_blank" rel="noreferrer">Repository ↗</a>
      {/if}
      {#if project.demo_url}
        <a class="button secondary" href={project.demo_url} target="_blank" rel="noreferrer">Live demo ↗</a>
      {/if}
    </div>
  {:else}
    <p class="empty-state" role="status">{message}</p>
  {/if}
</section>
