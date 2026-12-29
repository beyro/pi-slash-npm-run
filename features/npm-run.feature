Feature: npm script runner
  Users can find and run scripts from the current directory's package.json without leaving Pi.

  Scenario: Show and search available npm scripts
    Given the current directory contains package.json with scripts "dev", "build", and "test"
    When I type "/npm-run" and press Space
    Then I see all available npm scripts and their commands
    When I type "bui"
    Then I see "build" but not "dev" or "test"

  Scenario: Run a selected npm script
    Given the current directory contains package.json with a "test" script
    When I select "test" from the npm script list
    Then Pi runs "npm run test" in the current directory
    And I see the script output and exit status

  Scenario: Missing package.json
    Given the current directory has no package.json
    When I type "/npm-run" and press Space
    Then I see "No package.json found in the current directory"
