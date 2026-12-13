import {Events} from "discord.js";

import {handleTTSOwnerVoiceState} from "../services/ttsService.js";

export default {
  name: Events.VoiceStateUpdate,
  once: false,

  async execute(oldState, newState) {
    handleTTSOwnerVoiceState(oldState, newState);
  },
};
