import { Param, ParseUUIDPipe, UnprocessableEntityException } from '@nestjs/common';

export const UuidParam = (name: string) =>
  Param(
    name,
    new ParseUUIDPipe({
      exceptionFactory: () => new UnprocessableEntityException([`${name} must be a UUID`]),
    }),
  );
