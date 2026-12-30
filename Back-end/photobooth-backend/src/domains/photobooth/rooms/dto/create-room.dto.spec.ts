import { validate } from 'class-validator';
import { CreateRoomDto } from './create-room.dto';

describe('CreateRoomDto lobby timeout', () => {
  it.each([120, 150, 180])('accepts %i seconds', async (lobbyTimeoutSeconds) => {
    const dto = Object.assign(new CreateRoomDto(), {
      max_participants: 4,
      lobby_timeout_seconds: lobbyTimeoutSeconds,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects unsupported timeout values', async () => {
    const dto = Object.assign(new CreateRoomDto(), {
      max_participants: 4,
      lobby_timeout_seconds: 121,
    });

    const errors = await validate(dto);

    expect(errors.map((error) => error.property)).toContain('lobby_timeout_seconds');
  });
});
