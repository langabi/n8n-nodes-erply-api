import { INodeType, INodeTypeDescription, IExecuteFunctions, INodeExecutionData, IHttpRequestOptions } from 'n8n-workflow';

export class Erply implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Erply API',
		name: 'erply',
		icon: 'file:logo.svg',
		defaults: {
			name: 'Erply API',
		},
		credentials: [
			{
				name: 'erplyApi',
				required: true,
			},
		],
		group: ['input'],
		version: 1,
		description: 'Consume Erply API',
		inputs: ['main'],
		outputs: ['main'],
		subtitle: '={{$parameter["request"]}}',

		properties: [
			{
				// eslint-disable-next-line n8n-nodes-base/node-param-display-name-miscased
				displayName: 'Client code',
				name: 'clientCode',
				noDataExpression: true,
				type: 'string',
				default: '',
			},
			{
				displayName: 'Request',
				name: 'request',
				noDataExpression: true,
				type: 'string',
				default: 'getServiceEndpoints',
			},
			{
				displayName: 'Include Headers',
				name: 'includeHeaders',
				type: 'boolean',
				default: false,
				description: 'Whether to include headers in the output',
			},
			{
				displayName: 'JMES Path',
				name: 'jmesPath',
				type: 'string',
				default: 'records',
			},
			{
				displayName: 'Parameters',
				name: 'parameters',
				type: 'fixedCollection',
				default: {},
				typeOptions: {
					multipleValues: true,
				},
				options: [
					{
						displayName: 'Parameter',
						name: 'parameter',
						values: [
							{
								displayName: 'Key',
								name: 'key',
								type: 'string',
								default: '',
							},
							{
								displayName: 'Value',
								name: 'value',
								type: 'string',
								default: '',
							},
						],
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				// Get parameters for this item
				const clientCode = this.getNodeParameter('clientCode', i) as string;
				const request = this.getNodeParameter('request', i) as string;
				const includeHeaders = this.getNodeParameter('includeHeaders', i) as boolean;
				const parameters = this.getNodeParameter('parameters', i) as { parameter?: Array<{ key: string; value: string }> };

				// Build the request options
				const requestOptions: IHttpRequestOptions = {
					url: `https://${clientCode}.erply.com/api`,
					method: 'POST',
					qs: {
						request,
						clientCode,
					},
					returnFullResponse: includeHeaders,
				};

				// Add additional parameters from the parameters collection
				if (parameters?.parameter) {
					for (const param of parameters.parameter) {
						if (param.key && param.value !== undefined) {
							requestOptions.qs![param.key] = param.value;
						}
					}
				}

				// Make the request
				const response = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'erplyApi',
					requestOptions,
				);

				// Handle the response directly since we can't easily convert IExecuteFunctions to IExecuteSingleFunctions
				let responseData;
				if (includeHeaders) {
					responseData = {
						headers: response.headers || {},
						body: response.body || response,
					};
				} else {
					responseData = response.body || response;
				}

				// Apply JMES Path if specified
				const jmesPath = this.getNodeParameter('jmesPath', i) as string;
				if (jmesPath && responseData) {
					const jmespath = require('jmespath');
					try {
						const extractedData = jmespath.search(responseData, jmesPath);
						responseData = extractedData !== null ? extractedData : responseData;
					} catch (error) {
						// If JMES path fails, use original response
					}
				}

				// Add the processed data to return array
				if (Array.isArray(responseData)) {
					// If response is an array, add each item as separate execution data
					responseData.forEach((item: any) => {
						returnData.push({
							json: item,
							pairedItem: { item: i },
						});
					});
				} else {
					// If response is a single object, add it as one execution data item
					returnData.push({
						json: responseData,
						pairedItem: { item: i },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: error.message },
						pairedItem: { item: i },
					});
				} else {
					throw error;
				}
			}
		}

		return [returnData];
	}
}
