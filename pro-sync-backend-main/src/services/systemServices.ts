import { exec } from 'child_process';

/**
 * Opens a local or network folder path in the system's file explorer.
 * @param path The absolute path to the folder.
 * @returns A promise that resolves when the command is initiated.
 */
export const openFolder = (path: string): Promise<string> => {
    return new Promise((resolve, reject) => {
        if (!path) {
            return reject("Path is required");
        }

        let command;
        // If it's a file:// URL or http/https, use 'start' to open in default browser
        if (path.startsWith('file:') || path.startsWith('http:') || path.startsWith('https:')) {
            // Use 'cmd /c start "" "url"' to explicitly invoke the shell's start command
            // This is more robust for file:// URLs on Windows
            command = `cmd /c start "" "${path}"`;
        } else {
            command = `explorer "${path}"`;
        }

        console.log(`Executing system command: ${command}`);

        exec(command, (error, stdout, stderr) => {
            if (error) {
                console.error(`Exec error: ${error.message}`);
                // 'start' command often returns with code 0 even on failure, but if cmd fails it's good to know.
                return reject(`Failed to open folder: ${error.message}`);
            }
            if (stderr) {
                console.warn(`Exec stderr: ${stderr}`);
            }
            // Stdout/stderr might be empty for GUI apps
            resolve("Folder opened successfully");
        });
    });
};
