const { execSync } = require("child_process");
function puts(error, stdout, stderr) { util.puts(stdout) }

function gitPull(gitUrl) {
    try {
        execSync(`git pull`, { cwd: gitUrl }, puts);
    } catch (err) {
        console.error(err)
    }
}

function gitAdd(gitUrl) {
    try {
        execSync(`git add .`, { cwd: gitUrl }, puts);
    } catch (err) {
        console.error(err)
    }
}

function gitAutoCommit(gitUrl) {
    try {
        execSync(`git commit -a -m "auto sync"`, { cwd: gitUrl }, puts);
    } catch (err) {
        console.error(err)
    }
}

function gitPush(gitUrl) {
    try {
        execSync(`git push`, { cwd: gitUrl }, puts);
    } catch (err) {
        console.error(err)
    }
}

root = "./"

console.log("git add")
gitAdd(root)
console.log("git commit")
gitAutoCommit(root)
console.log("git pull")
gitPull(root)
console.log("git push")
gitPush(root)
