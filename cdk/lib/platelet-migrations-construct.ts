import { Construct } from "constructs";
import { createLambdaStatement, getRoleArnNameOnly } from "./utils";
import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as iam from "aws-cdk-lib/aws-iam";

export interface MigrationsConstructProps {
    region: string;
    graphQLEndpoint: string;
    graphqlAppSync: cdk.aws_appsync.IGraphqlApi;
}

export class MigrationsConstruct extends Construct {
    constructor(scope: Construct, id: string, props: MigrationsConstructProps) {
        super(scope, id);

        const role = new iam.Role(this, "MigrateLocationRecordsToDetailsRole", {
            assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
        });

        const migrateLocationsToDetails = new lambda.Function(
            this,
            "MigrateLocationRecordsToDetailsFunction",
            {
                runtime: lambda.Runtime.NODEJS_22_X,
                handler: "index.handler",
                code: lambda.Code.fromAsset(
                    "./lib/lambda/node/MigrateLocationRecordsToDetails/dist"
                ),
                environment: {
                    REGION: props.region,
                    GRAPHQL_ENDPOINT: props.graphQLEndpoint,
                },
                role,
                // the migration lists and updates every task
                timeout: cdk.Duration.minutes(15),
                memorySize: 512,
            }
        );
        createLambdaStatement(
            migrateLocationsToDetails,
            props.graphqlAppSync.arn,
            {
                queries: ["listTasks", "listScheduledTasks"],
                mutations: ["updateTask", "updateScheduledTask"],
            }
        );
        new cdk.CfnOutput(
            this,
            "AdminRoleNamesMigrateLocationRecordsToDetailsRole",
            {
                value: getRoleArnNameOnly(migrateLocationsToDetails),
            }
        );
    }
}
