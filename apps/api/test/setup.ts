// Nest loads this polyfill when the app boots (via @nestjs/core). Unit tests
// that never boot Nest still use decorators that read type metadata
// (class-transformer, class-validator, TypeORM), so load it for every test.
import 'reflect-metadata';
