import { Duration, RemovalPolicy } from "aws-cdk-lib";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

export interface StorageProps {
  prefix: string;
  allowedOrigins: string[];
}

/** Bucket privado de mídia (fotos de perfil e futuros anexos). Nada é público: o acesso é por URL assinada. */
export class Storage extends Construct {
  readonly media: s3.Bucket;

  constructor(scope: Construct, id: string, props: StorageProps) {
    super(scope, id);

    this.media = new s3.Bucket(this, "Media", {
      bucketName: `${props.prefix}-media`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      cors: [
        {
          allowedOrigins: props.allowedOrigins,
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT],
          allowedHeaders: ["*"],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(7) }],
      // Ambiente de desenvolvimento: `destroy` apaga tudo. Para uma AWS real, trocar por RETAIN.
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }
}
