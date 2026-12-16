<script>
  export let project;
  export let admin = false;

  let failedImage = "";
</script>

{#if project.image_url && project.image_url !== failedImage}
  <img
    class="cover"
    draggable="false"
    src={project.image_url}
    alt=""
    referrerpolicy="no-referrer"
    on:error={() => failedImage = project.image_url}
  />
{:else}
  <div class="cover placeholder" aria-hidden="true">&lt;/&gt;</div>
{/if}

<div class="project-card-top">
  <span class="project-label">{project.language || "Projekt"}</span>
  {#if admin}
    <span class="role-badge" class:draft={!project.published}>
      {project.published ? "Publiceret" : "Kladde"}
    </span>
  {/if}
</div>

<h3>{project.title}</h3>
<p>{project.description}</p>
