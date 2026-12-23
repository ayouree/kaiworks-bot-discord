import {Events} from "discord.js";

import {handleTTSOwnerVoiceState} from "../services/ttsService.js";
import {handle247VoiceState} from "../services/voice247Service.js";

export default {
  name: Events.VoiceStateUpdate,
  once: false,

  async execute(oldState, newState) {
    handleTTSOwnerVoiceState(oldState, newState);
    handle247VoiceState(oldState, newState);
  },
};
