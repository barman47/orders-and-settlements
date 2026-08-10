import express from 'express';
import { Application } from 'express';

import { AppServer } from '../../src/server';

export const buildTestApp = (): Application => new AppServer(express()).build();
