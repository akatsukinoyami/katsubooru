<script lang="ts">
	let { form } = $props();
</script>

<h1>Log in</h1>
<form method="POST">
	<label>Password <input type="password" name="password" autocomplete="current-password" required /></label>
	<button>Log in</button>
	{#if form?.wrong}<p role="alert">Wrong password.</p>{/if}
</form>
