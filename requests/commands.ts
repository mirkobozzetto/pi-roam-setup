// Whether Requests runs commands at all: an agent's script, a line's check, a watch. Off unless whoever starts Pi says
// so in its environment: a plugin that guards `bash` by its name doesn't read these commands until it is taught to.

export const runsCommands = () => process.env.PI_REQUESTS_COMMANDS === "on";

export const NO_COMMANDS = "Requests runs no commands on this Pi: use `bash`, or a line with a day (on)";
