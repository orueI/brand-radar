<script lang="ts">
  import { client } from "./lib/api";

  interface User {
    id: number;
    name: string;
    email: string;
    createdAt: string;
  }

  let users: User[] = $state([]);
  let name = $state("");
  let email = $state("");
  let loading = $state(false);
  let error = $state("");

  async function fetchUsers() {
    loading = true;
    error = "";
    try {
      const res = await client.api.users.$get();
      if (res.ok) {
        users = await res.json() as User[];
      }
    } catch (e) {
      error = "Failed to fetch users";
    } finally {
      loading = false;
    }
  }

  async function addUser() {
    if (!name || !email) return;
    error = "";
    try {
      const res = await client.api.users.$post({
        json: { name, email },
      });
      if (res.ok) {
        name = "";
        email = "";
        await fetchUsers();
      } else {
        error = "Failed to create user";
      }
    } catch (e) {
      error = "Failed to create user";
    }
  }

  async function deleteUser(id: number) {
    try {
      await client.api.users[":id"].$delete({
        param: { id: String(id) },
      });
      await fetchUsers();
    } catch (e) {
      error = "Failed to delete user";
    }
  }

  // Fetch on mount
  fetchUsers();
</script>

<main>
  <h1>👤 User Management</h1>

  <form onsubmit={(e) => { e.preventDefault(); addUser(); }}>
    <input bind:value={name} placeholder="Name" required />
    <input bind:value={email} placeholder="Email" type="email" required />
    <button type="submit">Add User</button>
  </form>

  {#if error}
    <p class="error">{error}</p>
  {/if}

  {#if loading}
    <p>Loading...</p>
  {:else if users.length === 0}
    <p>No users yet. Add one above!</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Name</th>
          <th>Email</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {#each users as user}
          <tr>
            <td>{user.id}</td>
            <td>{user.name}</td>
            <td>{user.email}</td>
            <td>
              <button onclick={() => deleteUser(user.id)}>🗑️ Delete</button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</main>

<style>
  main {
    max-width: 640px;
    margin: 2rem auto;
    font-family: system-ui, -apple-system, sans-serif;
    padding: 0 1rem;
  }

  form {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }

  input {
    padding: 0.5rem;
    border: 1px solid #ccc;
    border-radius: 4px;
    flex: 1;
  }

  button {
    padding: 0.5rem 1rem;
    background: #4f46e5;
    color: white;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }

  button:hover {
    background: #4338ca;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th, td {
    padding: 0.5rem;
    text-align: left;
    border-bottom: 1px solid #e5e7eb;
  }

  .error {
    color: #dc2626;
    font-weight: 500;
  }
</style>
