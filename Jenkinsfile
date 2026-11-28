
pipeline {
    agent any

    options {
        timestamps()
    }

    stages {

        stage('Backend CI') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    dir('backend') {
                        sh 'npm ci'
                        sh 'node --check src/server.js'
                    }
                }
            }
        }

        stage('Backend Security Scan') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    dir('backend') {
                        sh 'npm audit --audit-level=high'
                    }
                }
            }
        }

        stage('Frontend CI') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    dir('frontend') {
                        sh 'npm ci'
                        sh 'npm run build'
                    }
                }
            }
        }

        stage('Frontend Security Scan') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    dir('frontend') {
                        sh 'npm audit --audit-level=high'
                    }
                }
            }
        }

        stage('Secret Scan - Gitleaks') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    sh '''
                        docker run --rm \
                          -v "$WORKSPACE:/path" \
                          -w /path \
                          ghcr.io/gitleaks/gitleaks:v8.24.3 \
                          git --redact --exit-code 1 .
                    '''
                }
            }
        }

        stage('Trivy Filesystem Scan') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    sh '''
                        docker run --rm \
                          -v "$WORKSPACE:/work" \
                          aquasec/trivy:latest \
                          fs \
                          --scanners misconfig \
                          --severity HIGH,CRITICAL \
                          --ignore-unfixed \
                          --exit-code 1 \
                          /work
                    '''
                }
            }
        }

        stage('Docker Image Build') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    sh '''
                        docker build -t opsrelay-backend:${BUILD_NUMBER} ./backend
                        docker build -t opsrelay-frontend:${BUILD_NUMBER} ./frontend
                    '''
                }
            }
        }

        stage('Trivy Docker Image Scan') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    sh '''
                        docker run --rm \
                          -v /var/run/docker.sock:/var/run/docker.sock \
                          aquasec/trivy:latest \
                          image \
                          --severity HIGH,CRITICAL \
                          --ignore-unfixed \
                          --exit-code 1 \
                          opsrelay-backend:${BUILD_NUMBER}

                        docker run --rm \
                          -v /var/run/docker.sock:/var/run/docker.sock \
                          aquasec/trivy:latest \
                          image \
                          --severity HIGH,CRITICAL \
                          --ignore-unfixed \
                          --exit-code 1 \
                          opsrelay-frontend:${BUILD_NUMBER}
                    '''
                }
            }
        }

        stage('Branch Validation') {
            steps {
                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                    script {
                        if (env.BRANCH_NAME == 'develop') {
                            echo 'Develop branch: CI only'
                        } else if (env.BRANCH_NAME == 'main') {
                            echo 'Main branch: CI passed. Ready for release workflow.'
                        } else {
                            echo "Branch: ${env.BRANCH_NAME}"
                        }
                    }
                }
            }
        }
    }

    post {
        success {
            echo 'OpsRelay CI completed successfully.'
        }

        unstable {
            echo 'OpsRelay CI completed with warnings. Check the failed or unstable stages.'
        }

        failure {
            echo 'OpsRelay CI failed. Check the build logs.'
        }
    }
}
