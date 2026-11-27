const test = require("node:test");
const assert = require("node:assert/strict");

test("patient search keeps input in escaped prepared-statement parameters", async () => {
  const databasePath = require.resolve("../app/model/db.js");
  const repositoryPath = require.resolve("../app/model/gpRepository.js");
  const originalDatabase = require.cache[databasePath];
  let capturedQuery;

  require.cache[databasePath] = {
    id: databasePath,
    filename: databasePath,
    loaded: true,
    exports: {
      query: async (sql, params) => {
        capturedQuery = { sql, params };
        return [];
      },
    },
  };
  delete require.cache[repositoryPath];

  try {
    const repository = require(repositoryPath);
    const searchTerm = "' OR 1=1 --_%";
    await repository.searchPatients(searchTerm);

    assert.match(capturedQuery.sql, /first_name LIKE \? ESCAPE '!'/);
    assert.doesNotMatch(capturedQuery.sql, /' OR 1=1/);
    assert.deepEqual(capturedQuery.params, [
      searchTerm,
      `%\' OR 1=1 --!_!%%`,
      `%\' OR 1=1 --!_!%%`,
      `%\' OR 1=1 --!_!%%`,
      `%\' OR 1=1 --!_!%%`,
    ]);
  } finally {
    delete require.cache[repositoryPath];
    if (originalDatabase) {
      require.cache[databasePath] = originalDatabase;
    } else {
      delete require.cache[databasePath];
    }
  }
});
